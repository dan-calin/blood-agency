// Audio adapter for Blood Agency. Speech stays in RAM. stdout carries only
// state, input level, live hypotheses and the final UTF-8 transcript. stdin is owned by Blood.
#define MA_NO_RESOURCE_MANAGER
#define MA_NO_NODE_GRAPH
#define MA_NO_ENGINE
#define MA_NO_GENERATION
#define MA_NO_ENCODING
#define MA_NO_NULL
#define MINIAUDIO_IMPLEMENTATION
#include "miniaudio.h"
#include "whisper.h"
#ifdef AGENCY_VULKAN
#include "ggml-backend.h"
#endif
#include <cctype>
#include <algorithm>
#include <atomic>
#include <chrono>
#include <cmath>
#include <cstdio>
#include <functional>
#include <cstring>
#include <string>
#include <thread>
#include <vector>
#ifdef _WIN32
#include <windows.h>
#else
#include <poll.h>
#include <unistd.h>
#endif

constexpr unsigned rate = WHISPER_SAMPLE_RATE;
constexpr unsigned limit = 120 * rate;
struct Recording {
    std::vector<float> data = std::vector<float>(limit, 0.f);
    std::atomic<unsigned> filled{0}, level{0};
};

static void capture(ma_device* device, void*, const void* input, ma_uint32 count) {
    if (!input) return;
    auto& clip = *static_cast<Recording*>(device->pUserData);
    unsigned start = clip.filled.load();
    unsigned n = std::min<unsigned>(count, limit - start);
    const auto* src = static_cast<const float*>(input);
    float peak = 0;
    for (unsigned i=0; i<n; ++i) {
        clip.data[start+i] = src[i];
        peak = std::max(peak, std::abs(src[i]));
    }
    clip.level.store(static_cast<unsigned>(std::min(peak*350.f, 100.f)));
    clip.filled.store(start+n);
}

// A closed input pipe cancels recording if the app exits. Explicit 'T'
// or the two-minute cap releases the microphone before the final pass.
static int command() {
#ifdef _WIN32
    DWORD pending = 0, n = 0;
    char c = 0;
    HANDLE pipe = GetStdHandle(STD_INPUT_HANDLE);
    if (!PeekNamedPipe(pipe, nullptr, 0, nullptr, &pending, nullptr)) return -1;
    if (!pending) return 0;
    return ReadFile(pipe, &c, 1, &n, nullptr) && n && c=='T' ? 1 : -1;
#else
    pollfd f{STDIN_FILENO, POLLIN, 0};
    if (poll(&f, 1, 0) <= 0) return 0;
    char c = 0;
    return read(STDIN_FILENO, &c, 1)==1 && c=='T' ? 1 : -1;
#endif
}

#ifdef AGENCY_VULKAN
// Device numbering in whisper.cpp counts only graphics devices. Prefer a
// discrete adapter even when the system enumerates integrated graphics first.
static int device_index=-1;
static std::string device_name;
static std::atomic<bool> gpu_backend{false};
static bool select_device() {
#ifdef _WIN32
    if (!LoadLibraryExW(L"vulkan-1.dll",nullptr,LOAD_LIBRARY_SEARCH_SYSTEM32)) return false;
#endif
    int index=0;
    for (size_t i=0; i<ggml_backend_dev_count(); ++i) {
        auto dev=ggml_backend_dev_get(i);
        const auto type=ggml_backend_dev_type(dev);
        if (type!=GGML_BACKEND_DEVICE_TYPE_GPU && type!=GGML_BACKEND_DEVICE_TYPE_IGPU) continue;
        const int current=index++;
        std::string desc=ggml_backend_dev_description(dev);
        std::string name=desc;
        for (auto& ch:name) ch=static_cast<char>(std::tolower(static_cast<unsigned char>(ch)));
        if (name.find("llvmpipe")!=std::string::npos || name.find("lavapipe")!=std::string::npos ||
            name.find("swiftshader")!=std::string::npos || name.find("software")!=std::string::npos ||
            name.find("microsoft basic render")!=std::string::npos) continue;
        if (device_index>=0 && type!=GGML_BACKEND_DEVICE_TYPE_GPU) continue;
        device_index=current;
        for (auto& ch:desc) if (static_cast<unsigned char>(ch)<32) ch=' ';
        device_name=desc;
        if (type==GGML_BACKEND_DEVICE_TYPE_GPU) break;
    }
    return device_index>=0;
}
constexpr bool accelerated=true;
#else
constexpr bool accelerated=false;
#endif

struct Engine {
    whisper_context* ctx=nullptr;
    bool turbo=false;
    bool gpu=accelerated;
    ~Engine() { if (ctx) whisper_free(ctx); }
    bool load(bool large) {
        if (ctx && turbo==large) return true;
        if (ctx) whisper_free(ctx);
        turbo=large;
        auto settings=whisper_context_default_params();
        settings.use_gpu=gpu;
#ifdef AGENCY_VULKAN
        settings.gpu_device=device_index;
        gpu_backend.store(false);
#endif
        ctx=whisper_init_from_file_with_params(turbo ? "ggml-large-v3-turbo-q5_0.bin" : "ggml-small-q5_1.bin",settings);
#ifdef AGENCY_VULKAN
        // The pinned whisper.cpp version can silently fall back internally.
        // Don't advertise GPU or use the faster schedule unless it initialized.
        if (gpu && !gpu_backend.load()) {
            if (ctx) whisper_free(ctx);
            ctx=nullptr;
        }
#endif
        return ctx!=nullptr;
    }
    bool load_for_capture(bool large) {
        if (load(large)) return true;
        if (!gpu) return false;
        // A failed allocation after READY must reuse the in-memory audio,
        // never start a second recording. The Vulkan build also links CPU.
        gpu=false;
        std::puts("DEVICE CPU");
        return load(large);
    }
};

static bool has_signal(const float* data, unsigned n) {
    if (!n) return false;
    double sum=0;
    for (unsigned i=0;i<n;++i) sum+=data[i]*data[i];
    return std::isfinite(sum) && sum/n>=1e-7;
}

static std::string recognize(whisper_context* ctx,const std::string& language,const float* data,
                             unsigned n,std::atomic<bool>* stop=nullptr) {
    auto params=whisper_full_default_params(WHISPER_SAMPLING_GREEDY);
    params.n_threads=static_cast<int>(std::clamp(std::thread::hardware_concurrency()/2, 1u, 6u));
    params.print_progress=params.print_timestamps=params.print_special=params.print_realtime=false;
    params.language=language.c_str();
    params.translate=false;
    params.no_context=true;
    params.suppress_nst=true;
    params.temperature_inc=0;
    params.greedy.best_of=1;
    if (stop) {
        params.audio_ctx=n<7*rate ? 448 : 640;
        params.single_segment=true;
        params.max_tokens=accelerated ? std::min(90u,8+14*n/rate) : 90;
        params.abort_callback=[](void* arg) { return static_cast<std::atomic<bool>*>(arg)->load(); };
        params.abort_callback_user_data=stop;
    }
    if (whisper_full(ctx,params,data,static_cast<int>(n))!=0) return {};
    std::string result;
    for (int i=0; i<whisper_full_n_segments(ctx); ++i) {
        if (whisper_full_get_segment_no_speech_prob(ctx,i)<0.85f) result+=whisper_full_get_segment_text(ctx,i);
    }
    for (char& c : result) if (c=='\n' || c=='\r') c=' ';
    if (result.find_first_not_of(" \t")==std::string::npos) return {};
    return result;
}

// An early Auto guess can translate a Romanian syllable into English. For
// the first few seconds compare both supported languages on the same audio
// and wait when neither decoding is convincing. The final pass always uses
// the user's language selection on the full, unmodified capture.
static float confidence(whisper_context* ctx) {
    int count=0;
    float sum=0;
    if (!whisper_full_n_segments(ctx)) return 0;
    for (int i=0;i<whisper_full_n_tokens(ctx,0);++i) {
        auto t=whisper_full_get_token_data(ctx,0,i);
        if (t.id>=whisper_token_eot(ctx)) continue;
        ++count;
        sum+=t.plog;
    }
    return count ? std::exp(sum/count) : 0;
}

// Require two agreeing words across windows (or across decodes) before
// trusting a fragment. An isolated syllable can give a confident but wrong
// translation. Ignore punctuation and case, never slice a UTF-8 word.
static std::string first_words(const std::string& text) {
    std::string key;
    unsigned count=0;
    bool space=true;
    for (unsigned char c:text) {
        if (c==' ' || c=='\t') { space=true;continue; }
        if (c<128 && !std::isalnum(c)) continue;
        if (space) {
            if (++count>2) break;
            if (!key.empty()) key+=' ';
        }
        space=false;
        key+=static_cast<char>(std::tolower(c));
    }
    return count>=2 ? key : "";
}

struct InitialDraft {
    std::string last_ro, last_en;
    std::string decode(whisper_context* ctx,const float* data,unsigned n,std::atomic<bool>& stop) {
        auto ro=recognize(ctx,"ro",data,n,&stop);
        const float a=ro.empty()?0:confidence(ctx);
        if (stop.load()) return {};
        auto en=recognize(ctx,"en",data,n,&stop);
        const float b=en.empty()?0:confidence(ctx);
        const auto r=first_words(ro),e=first_words(en);
        const bool consistent_ro=!r.empty() && (r==last_ro || r==e);
        const bool consistent_en=!e.empty() && (e==last_en || e==r);
        last_ro=r;
        last_en=e;
        // A short, forced English decode can confidently translate a
        // Romanian phrase. When the decodes disagree, require Whisper's
        // independent language detector to support English on the same
        // audio before showing it. The latest mel data is still in ctx.
        const bool english=(consistent_en && b>=0.40f && b>a) ||
            (n>=rate*3/2 && b>=0.58f && b>a+0.17f);
        if (english) {
            if (r==e && !r.empty()) return en;
            if (stop.load()) return {};
            const int id=whisper_lang_id("en");
            std::vector<float> probabilities(whisper_lang_max_id()+1);
            if (id>=0 && whisper_lang_auto_detect(ctx,0,4,probabilities.data())==id &&
                probabilities[id]>=0.80f) return en;
            return {};
        }
        if (consistent_ro && a>=0.22f && a>b-0.04f) return ro;
        // Multilingual Small can split one Romanian word into several
        // low-probability tokens. Accept an unambiguous gap after a phrase.
        if (n>=rate*3/2 && a>=0.29f && a>b+0.07f) return ro;
        return {};
    }
};

// The audio callback writes only past the published sample count. The buffer
// is fixed until this worker joins. Decode the latest window, never a backlog.
static void preview(Recording& clip,const std::string& language,std::atomic<bool>& stop,Engine& engine,bool turbo) {
    // Overlap initialization with capture, so even a cold shader cache
    // doesn't discard the first syllables. Keep the context for finalization.
    if (!engine.load_for_capture(accelerated && turbo)) return;
#ifdef AGENCY_VULKAN
    if (engine.gpu) std::printf("DEVICE GPU %s\n",device_name.c_str());
#endif
    auto* ctx=engine.ctx;
    unsigned seen=0;
    const unsigned step=engine.gpu ? rate*25/100 : rate*6/5;
    const unsigned initial=engine.gpu ? rate*7/10 : (language=="auto" ? rate*31/10 : step);
    std::string previous;
    unsigned onset=0,latest=0;
    InitialDraft early;
    bool heard=false;
    while (!stop.load()) {
        unsigned n=clip.filled.load();
        if (n-seen<(seen ? step : initial)) {
            std::this_thread::sleep_for(std::chrono::milliseconds(accelerated?12:40));
            continue;
        }
        const bool speech=has_signal(clip.data.data()+seen,n-seen);
        seen=n;
        if (!speech) {
            if (!heard) onset=n;
            if (!engine.gpu || !heard || n-latest>rate) continue;
        } else { heard=true;latest=n; }
        if (engine.gpu && n-onset<initial) continue;
        unsigned start=n>rate*10 ? n-rate*10 : 0;
        const auto* data=clip.data.data()+start;
        auto text=engine.gpu && language=="auto" && n-onset<rate*31/10
            ? early.decode(ctx,data,n-start,stop)
            : recognize(ctx,language,data,n-start,&stop);
        // Very short fragments can trigger long repeated phrases before
        // Whisper has enough context. Keep the previous draft until the
        // next pass instead of flashing a physically implausible word count.
        unsigned words=0;
        bool inside=false;
        for (char c:text) {
            bool current=c!=' ' && c!='\t';
            if (current && !inside) ++words;
            inside=current;
        }
        if (words>4+6*(n-start)/rate) continue;
        if (engine.gpu && n-onset<rate*3/2) {
            if (words>1+4*(n-onset)/rate) continue;
            if (language!="auto" && confidence(ctx)<0.30f) continue;
        }
        // Wait for real words instead of flashing punctuation or an ellipsis.
        if (!stop.load() && text.find_first_not_of(" \t-.?!,\xe2\x80\xa6")!=std::string::npos) {
            if (start) text="\xe2\x80\xa6 "+text;
            if (text!=previous) std::printf("PARTIAL %s\n",text.c_str());
            previous=std::move(text);
        }
    }
}

// File replay exercises live timing without opening an audio device.
static int record(std::vector<float>& samples,const std::string& language,bool replay,Engine& engine,bool turbo) {
    Recording clip;
    ma_device dev;
    if (replay) {
        clip.data.swap(samples);
    } else {
        ma_device_config conf = ma_device_config_init(ma_device_type_capture);
        conf.capture.channels = 1;
        conf.capture.format = ma_format_f32;
        conf.sampleRate = rate;
        conf.dataCallback = capture;
        conf.pUserData = &clip;
        if (ma_device_init(nullptr, &conf, &dev) != MA_SUCCESS) return 3;
        if (ma_device_start(&dev) != MA_SUCCESS) { ma_device_uninit(&dev); return 3; }
    }
    const auto start = std::chrono::steady_clock::now();
    std::atomic<bool> stop{false};
    int signal = 0;
    std::puts("READY");
    std::thread worker(preview,std::ref(clip),std::cref(language),std::ref(stop),std::ref(engine),turbo);
    while (clip.filled.load()<clip.data.size()) {
        auto elapsed=std::chrono::steady_clock::now()-start;
        if (elapsed>=std::chrono::seconds(120)) break;
        if (replay) {
            unsigned n=static_cast<unsigned>(std::chrono::duration<double>(elapsed).count()*rate);
            clip.filled.store(std::min<unsigned>(n,static_cast<unsigned>(clip.data.size())));
        } else {
            signal=command();
            if (signal) break;
        }
        std::printf("LEVEL %u\n",clip.level.exchange(0));
        std::this_thread::sleep_for(std::chrono::milliseconds(90));
    }
    stop.store(true);
    if (!replay) ma_device_uninit(&dev);
    worker.join();
    if (signal < 0) return 4;
    clip.data.resize(clip.filled.load());
    samples.swap(clip.data);
    return 0;
}

#ifdef _WIN32
using Path = const wchar_t*;
#else
using Path = const char*;
#endif

static int decode(Path filename, std::vector<float>& samples) {
    ma_decoder decoder;
    ma_decoder_config config = ma_decoder_config_init(ma_format_f32, 1, rate);
#ifdef _WIN32
    if (ma_decoder_init_file_w(filename,&config,&decoder) != MA_SUCCESS) return 5;
#else
    if (ma_decoder_init_file(filename,&config,&decoder) != MA_SUCCESS) return 5;
#endif
    samples.resize(limit+1);
    ma_uint64 len=0;
    auto status=ma_decoder_read_pcm_frames(&decoder, samples.data(), limit+1, &len);
    ma_decoder_uninit(&decoder);
    if (len>limit) return 6;
    if (!len || (status!=MA_SUCCESS && status!=MA_AT_END)) return 5;
    samples.resize(static_cast<size_t>(len));
    return 0;
}

static int transcribe(const std::string& language, const std::vector<float>& clip, bool turbo, Engine& engine) {
    if (clip.size()<rate/3 || !has_signal(clip.data(),static_cast<unsigned>(clip.size()))) return 7;
    std::puts("THINK");
    if (!engine.load_for_capture(turbo)) return 8;
    auto result=recognize(engine.ctx,language,clip.data(),static_cast<unsigned>(clip.size()));
    if (result.empty()) return 7;
    std::printf("OK %s\n",result.c_str());
    return 0;
}

#ifdef _WIN32
int wmain(int argc,wchar_t** argv) {
    auto arg = [&](int i) { std::wstring a(argv[i]); return std::string(a.begin(),a.end()); };
#else
int main(int argc,char** argv) {
    auto arg = [&](int i) { return std::string(argv[i]); };
#endif
    std::setvbuf(stdout,nullptr,_IONBF,0);
    if (argc<3 || (arg(1)!="ro" && arg(1)!="en" && arg(1)!="auto")) return 2;
    const bool turbo=arg(argc-1)=="--turbo";
    if (turbo) --argc;
    std::vector<float> samples;
    int code=2;
    Engine engine;
#ifdef AGENCY_VULKAN
    whisper_log_set([](enum ggml_log_level, const char* line, void*) {
        if (line && std::strstr(line,"using Vulkan")) gpu_backend.store(true);
    },nullptr);
    if (!select_device()) return 9;
#else
    whisper_log_set([](enum ggml_log_level, const char*, void*){},nullptr);
#endif
    if (argc==3 && arg(2)=="--probe") {
        if (!engine.load(turbo)) return 8;
#ifdef AGENCY_VULKAN
        std::printf("DEVICE GPU %s\n",device_name.c_str());
#else
        std::puts("DEVICE CPU");
#endif
        return 0;
    }
    if (argc==3 && arg(2)=="--listen") code=record(samples,arg(1),false,engine,turbo);
    if (argc==4 && arg(2)=="--replay") {
        code=decode(argv[3],samples);
        if (!code) code=record(samples,arg(1),true,engine,turbo);
    }
    if (argc==4 && arg(2)=="--file") code=decode(argv[3],samples);
    return code ? code : transcribe(arg(1),samples,turbo,engine);
}
