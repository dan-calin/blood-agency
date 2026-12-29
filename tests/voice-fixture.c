// Simulated desktop protocol. This executable has no audio-device code.
#include <stdio.h>
#include <string.h>
#include <process.h>
#include <errno.h>
int main(int argc,char **argv) {
    if(argc!=3 || strcmp(argv[2],"--listen")) return 1;
    FILE *log=NULL;
    if (strstr(argv[0],"-vulkan")) {
        if (fopen_s(&log,"attempts.log","ab")) return 2;
        fputs("gpu\n",log);
        fclose(log);
        // In the first two tests emulate a driver that rejects the request
        // before READY. A separately staged real helper may only replay a WAV.
        if (strcmp(argv[1],"auto")) return 9;
        int status=(int)_spawnl(_P_WAIT,"agency-voice-replay.exe","agency-voice-replay.exe",
                            "auto","--replay","speech.wav",(char *)NULL);
        int error=errno;
        if (!fopen_s(&log,"replay-status.log","ab")) {
            fprintf(log,"status=%d errno=%d\n",status,error);
            fclose(log);
        }
        return status;
    }
    if (strcmp(argv[1],"en")) return 1;
    if(fopen_s(&log,"listens.log","ab")) return 2;
    fputs("listening\n",log);
    fclose(log);
    puts("READY");
    puts("PARTIAL Fixture preview");
    fflush(stdout);
    if(getchar()!='T') return 4;
    puts("THINK");
    puts("OK Fixture speech");
    return 0;
}
