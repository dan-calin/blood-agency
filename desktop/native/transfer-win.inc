// The Blood Win32 shell is STA. Register a copy-only OLE target for Explorer
// and image sources. Older hosts can still receive WM_DROPFILES.
#include <ole2.h>
#include <shellapi.h>

static void ag_win_wake(WinShell *s) {
    (void)push_event_shell(s,(HostEvent){ .kind=EV_TICK,.t_ns=mono_ns() });
    signal_wake(s);
}

static void ag_win_files(AgPayload *p,HDROP files,uint64_t room) {
    UINT count=DragQueryFileW(files,0xffffffffu,NULL,0);
    if (!count) { ag_problem(p,AG_BAD,room);return; }
    size_t len=0;
    uint8_t *bytes=NULL;
    for (UINT i=0; i<count; i++) {
        UINT n=DragQueryFileW(files,i,NULL,0);
        if (!n || n>32767) goto bad;
        WCHAR *wide=malloc(((size_t)n+1)*sizeof(WCHAR));
        if (!wide) goto bad;
        if (DragQueryFileW(files,i,wide,n+1)!=n) { free(wide); goto bad; }
        int size=WideCharToMultiByte(CP_UTF8,WC_ERR_INVALID_CHARS,wide,(int)n,NULL,0,NULL,NULL);
        if (size<=0 || len+(i?1:0)+(size_t)size>AG_FILE_LIMIT) { free(wide);goto bad; }
        uint8_t *next=realloc(bytes,len+(i?1:0)+(size_t)size);
        if (!next) { free(wide);goto bad; }
        bytes=next;
        if (i) bytes[len++]=0;
        int got=WideCharToMultiByte(CP_UTF8,WC_ERR_INVALID_CHARS,wide,(int)n,(char *)bytes+len,size,NULL,NULL);
        free(wide);
        if (got!=size) goto bad;
        len+=(size_t)got;
    }
    ag_store(p,AG_PATHS,bytes,len,room);
    return;
bad:
    free(bytes);
    ag_problem(p,AG_BAD,room);
}

static void ag_win_png(AgPayload *p,HGLOBAL block,uint64_t room) {
    SIZE_T size=GlobalSize(block);
    if (size<12 || size>AG_FILE_LIMIT+4096u) { ag_problem(p,AG_BAD,room);return; }
    const uint8_t *base=GlobalLock(block);
    if (!base) { ag_problem(p,AG_BAD,room);return; }
    // GlobalSize includes allocation padding. Keep the actual PNG stream.
    size_t len=8;
    bool ok=!memcmp(base,"\x89PNG\r\n\x1a\n",8);
    while (ok && len<=size-12) {
        size_t n=((size_t)base[len]<<24)|((size_t)base[len+1]<<16)|((size_t)base[len+2]<<8)|base[len+3];
        if (n>size-len-12) break;
        bool end=!memcmp(base+len+4,"IEND",4);
        len+=12+n;
        if (end) {
            if (len>AG_FILE_LIMIT) break;
            uint8_t *copy=malloc(len);
            if (!copy) break;
            memcpy(copy,base,len);
            GlobalUnlock(block);
            ag_store(p,AG_IMAGE,copy,len,room);
            return;
        }
    }
    GlobalUnlock(block);
    ag_problem(p,AG_BAD,room);
}

static void ag_win_bitmap(AgPayload *p,HBITMAP bitmap,uint64_t room) {
    BITMAP info={0};
    // Let Windows synthesize CF_BITMAP for CF_DIB and CF_DIBV5 sources.
    if (!bitmap || !GetObjectW(bitmap,sizeof info,&info) || info.bmWidth<1 || info.bmHeight<1 ||
            (uint64_t)info.bmWidth*info.bmHeight>AG_PIXEL_LIMIT) {
        ag_problem(p,AG_BAD,room);return;
    }
    size_t size=4u*(size_t)info.bmWidth*(size_t)info.bmHeight;
    BITMAPINFO bi={0};
    bi.bmiHeader.biSize=sizeof(BITMAPINFOHEADER);
    bi.bmiHeader.biWidth=info.bmWidth;
    bi.bmiHeader.biHeight=-info.bmHeight;
    bi.bmiHeader.biPlanes=1;
    bi.bmiHeader.biBitCount=32;
    bi.bmiHeader.biCompression=BI_RGB;
    uint8_t *raw=malloc(size);
    HDC dc=GetDC(NULL);
    bool ok=dc && raw && GetDIBits(dc,bitmap,0,(UINT)info.bmHeight,raw,&bi,DIB_RGB_COLORS)==info.bmHeight;
    if (dc) ReleaseDC(NULL,dc);
    if (!ok) { free(raw);ag_problem(p,AG_BAD,room);return; }
    for (size_t i=0;i<size;i+=4) {
        uint8_t b=raw[i];raw[i]=raw[i+2];raw[i+2]=b;raw[i+3]=255;
    }
    ag_store(p,AG_RGBA,raw,size,room);
    p->width=(uint32_t)info.bmWidth;p->height=(uint32_t)info.bmHeight;
}

static void ag_clipboard(WinShell *s,AgPayload *p,uint64_t room) {
    UINT png=RegisterClipboardFormatW(L"PNG");
    if (!OpenClipboard(s->hwnd)) return;
    if (IsClipboardFormatAvailable(CF_HDROP)) {
        ag_win_files(p,(HDROP)GetClipboardData(CF_HDROP),room);
    } else if (png && IsClipboardFormatAvailable(png)) {
        ag_win_png(p,(HGLOBAL)GetClipboardData(png),room);
    } else if (IsClipboardFormatAvailable(CF_BITMAP)) {
        ag_win_bitmap(p,(HBITMAP)GetClipboardData(CF_BITMAP),room);
    }
    CloseClipboard();
}

typedef struct AgTarget {
    IDropTarget iface;
    LONG refs;
    WinShell *shell;
    uint64_t room;
    FORMATETC fmt;
} AgTarget;

static HRESULT STDMETHODCALLTYPE ag_query(IDropTarget *self,REFIID id,void **out) {
    if (!out) return E_POINTER;
    *out=NULL;
    if (!IsEqualIID(id,&IID_IUnknown) && !IsEqualIID(id,&IID_IDropTarget)) return E_NOINTERFACE;
    *out=self;
    InterlockedIncrement(&((AgTarget *)self)->refs);
    return S_OK;
}
static ULONG STDMETHODCALLTYPE ag_retain(IDropTarget *self) {
    return (ULONG)InterlockedIncrement(&((AgTarget *)self)->refs);
}
static ULONG STDMETHODCALLTYPE ag_release(IDropTarget *self) {
    LONG refs=InterlockedDecrement(&((AgTarget *)self)->refs);
    if (!refs) free(self);
    return (ULONG)refs;
}

static bool ag_can_drop(AgTarget *t,POINTL pt,DWORD effects) {
    WinShell *s=t->shell;
    if (!s || !t->fmt.cfFormat || t->room!=s->agency.room || !(effects&DROPEFFECT_COPY)) return false;
    POINT pos={pt.x,pt.y};
    if (!ScreenToClient(s->hwnd,&pos)) return false;
    float scale=effective_scale(s);
    return ag_inside(&s->agency,pos.x/scale,pos.y/scale);
}
static void ag_win_feedback(AgTarget *t,bool over) {
    if (t->shell && t->shell->agency.hover!=over) {
        t->shell->agency.hover=over;
        ag_win_wake(t->shell);
    }
}
static HRESULT STDMETHODCALLTYPE ag_over(IDropTarget *self,DWORD keys,POINTL pt,DWORD *effect) {
    (void)keys;
    if (!effect) return E_POINTER;
    AgTarget *t=(AgTarget *)self;
    bool ok=ag_can_drop(t,pt,*effect);
    *effect=ok?DROPEFFECT_COPY:DROPEFFECT_NONE;
    ag_win_feedback(t,ok);
    return S_OK;
}
static HRESULT STDMETHODCALLTYPE ag_enter(IDropTarget *self,IDataObject *data,DWORD keys,POINTL pt,DWORD *effect) {
    AgTarget *t=(AgTarget *)self;
    t->room=t->shell?t->shell->agency.room:0;
    t->fmt=(FORMATETC){0};
    CLIPFORMAT types[]={CF_HDROP,(CLIPFORMAT)RegisterClipboardFormatW(L"PNG"),CF_BITMAP};
    for (unsigned i=0;data && i<3;i++) {
        FORMATETC fmt={types[i],NULL,DVASPECT_CONTENT,-1,types[i]==CF_BITMAP?TYMED_GDI:TYMED_HGLOBAL};
        if (fmt.cfFormat && IDataObject_QueryGetData(data,&fmt)==S_OK) { t->fmt=fmt;break; }
    }
    return ag_over(self,keys,pt,effect);
}
static HRESULT STDMETHODCALLTYPE ag_leave(IDropTarget *self) {
    AgTarget *t=(AgTarget *)self;
    t->fmt.cfFormat=0;t->room=0;
    ag_win_feedback(t,false);
    return S_OK;
}
static HRESULT STDMETHODCALLTYPE ag_drop(IDropTarget *self,IDataObject *data,DWORD keys,POINTL pt,DWORD *effect) {
    (void)keys;
    if (!effect) return E_POINTER;
    AgTarget *t=(AgTarget *)self;
    bool ok=ag_can_drop(t,pt,*effect);
    *effect=DROPEFFECT_NONE;
    STGMEDIUM medium={0};
    if (ok && data && SUCCEEDED(IDataObject_GetData(data,&t->fmt,&medium))) {
        if (t->shell && t->room && t->room==t->shell->agency.room) {
            AgPayload *p=&t->shell->agency.drop;
            if (medium.tymed==TYMED_HGLOBAL && t->fmt.cfFormat==CF_HDROP)
                ag_win_files(p,(HDROP)medium.hGlobal,t->room);
            else if (medium.tymed==TYMED_GDI && t->fmt.cfFormat==CF_BITMAP)
                ag_win_bitmap(p,medium.hBitmap,t->room);
            else if (medium.tymed==TYMED_HGLOBAL)
                ag_win_png(p,medium.hGlobal,t->room);
            else ag_problem(p,AG_BAD,t->room);
            if (p->length) *effect=DROPEFFECT_COPY;
            ag_win_wake(t->shell);
        }
        ReleaseStgMedium(&medium);
    }
    return ag_leave(self);
}

static IDropTargetVtbl ag_vtbl={ag_query,ag_retain,ag_release,ag_enter,ag_over,ag_leave,ag_drop};

static void ag_register(WinShell *s) {
    if (!s->hwnd) return;
    AgTransfers *a=&s->agency;
    a->ole=SUCCEEDED(OleInitialize(NULL));
    if (a->ole) {
        AgTarget *t=calloc(1,sizeof *t);
        if (t) {
            t->iface.lpVtbl=&ag_vtbl;t->refs=1;t->shell=s;
            if (SUCCEEDED(RegisterDragDrop(s->hwnd,&t->iface))) {
                a->registered=true;a->target=t;return;
            }
            ag_release(&t->iface);
        }
    }
    DragAcceptFiles(s->hwnd,TRUE);
    a->legacy=true;
}
static void ag_unregister(WinShell *s) {
    AgTransfers *a=&s->agency;
    if (a->registered && a->target) {
        AgTarget *t=a->target;
        t->shell=NULL;
        if (s->hwnd) RevokeDragDrop(s->hwnd);
        ag_release(&t->iface);
    }
    if (a->legacy && s->hwnd) DragAcceptFiles(s->hwnd,FALSE);
    if (a->ole) OleUninitialize();
    ag_dispose(a);
}

static void ag_legacy_files(WinShell *s,HDROP files) {
    POINT point;
    float scale=effective_scale(s);
    if (DragQueryPoint(files,&point) && ag_inside(&s->agency,point.x/scale,point.y/scale)) {
        ag_win_files(&s->agency.drop,files,s->agency.room);
        ag_win_wake(s);
    }
    DragFinish(files);
}
#include "transfer-api.inc"
