// Exercise the app's real Win32 adapter without opening the system clipboard.
// Use a read-only in-memory clipboard and real Win32/OLE data objects.
#define COBJMACROS
#define UNICODE
#include <windows.h>
#include <shlobj.h>
#include <stdio.h>
#include "../desktop/native/transfer.h"

typedef struct WinShell { HWND hwnd; AgTransfers agency; unsigned wakes; } WinShell;
typedef struct HostEvent { int kind; uint64_t t_ns; } HostEvent;
enum { EV_TICK=1 };
#define BORROW_SHELL(s,host) WinShell *s=(WinShell *)(uintptr_t)(host)
static float effective_scale(WinShell *s) { (void)s;return 1.0f; }
static bool push_event_shell(WinShell *s,HostEvent e) { (void)s;return e.kind==EV_TICK; }
static void signal_wake(WinShell *s) { s->wakes++; }
static uint64_t mono_ns(void) { return 0; }
static UINT currentFormat;
static HANDLE currentData;
static BOOL fixture_open(HWND h) { return h!=NULL; }
static BOOL fixture_has(UINT f) { return f==currentFormat && currentData; }
static HANDLE fixture_get(UINT f) { return fixture_has(f)?currentData:NULL; }
#define OpenClipboard fixture_open
#define IsClipboardFormatAvailable fixture_has
#define GetClipboardData fixture_get
#define CloseClipboard() ((void)0)
#include "../desktop/native/transfer-win.inc"
#undef OpenClipboard
#undef IsClipboardFormatAvailable
#undef GetClipboardData
#undef CloseClipboard

#define CHECK(x) do { if (!(x)) { fprintf(stderr,"Failure line %d: %s, Win32 %lu\n",__LINE__,#x,GetLastError());exit(1); } } while (0)
static void put(UINT format,HANDLE object) {
    if (currentFormat==CF_BITMAP) DeleteObject(currentData);
    else if (currentData) GlobalFree(currentData);
    CHECK(object || !format);
    currentFormat=format;
    currentData=object;
}
static HGLOBAL memory(const void *bytes,size_t count) {
    HGLOBAL h=GlobalAlloc(GMEM_MOVEABLE|GMEM_ZEROINIT,count);
    void *p=h?GlobalLock(h):NULL;
    CHECK(p);
    memcpy(p,bytes,count);
    GlobalUnlock(h);
    return h;
}
static HDROP files(void) {
    const WCHAR names[]=L"C:\\Example\\First.txt\0C:\\Example\\Notes \u4f60\u597d.png\0";
    DROPFILES d={.pFiles=sizeof(DROPFILES),.pt={125,75},.fWide=TRUE};
    uint8_t data[sizeof d+sizeof names];
    memcpy(data,&d,sizeof d);
    memcpy(data+sizeof d,names,sizeof names);
    return (HDROP)memory(data,sizeof data);
}
static HRESULT STDMETHODCALLTYPE available(IDataObject *self,FORMATETC *fmt) {
    (void)self;
    return fixture_has(fmt->cfFormat)?S_OK:DV_E_FORMATETC;
}
static HRESULT STDMETHODCALLTYPE get_object(IDataObject *self,FORMATETC *fmt,STGMEDIUM *data) {
    if (available(self,fmt)!=S_OK) return DV_E_FORMATETC;
    data->tymed=fmt->tymed;
    data->hGlobal=OleDuplicateData(currentData,currentFormat,0);
    data->pUnkForRelease=NULL;
    return data->hGlobal?S_OK:E_OUTOFMEMORY;
}
static uint64_t host;
static void expect(int clipboard,uint64_t format,const void *expected,size_t bytes) {
    uint64_t kind=0,w=0,h=0;
    CHECK(agency_transfer_read(host,101,clipboard,&kind,&w,&h)==bytes);
    CHECK(kind==format && (format!=AG_RGBA || (w==2 && h==1)));
    uint8_t *buf=malloc(bytes);
    CHECK(buf && agency_transfer_copy(host,clipboard,buf,bytes)==bytes);
    CHECK(!memcmp(buf,expected,bytes));
    CHECK(!agency_transfer_copy(host,clipboard,buf,bytes));
    free(buf);
}
int main(void) {
    WinShell shell={0};
    shell.hwnd=CreateWindowExW(0,L"STATIC",NULL,WS_POPUP,0,0,400,400,NULL,NULL,NULL,NULL);
    CHECK(shell.hwnd);
    host=(uintptr_t)&shell;
    CHECK(!agency_transfer_zone(host,101,100,40,300,260));
    CHECK(shell.agency.ole && shell.agency.registered);
    static const char names[]="C:\\Example\\First.txt\0C:\\Example\\Notes \xe4\xbd\xa0\xe5\xa5\xbd.png";
    put(CF_HDROP,files());
    expect(1,AG_PATHS,names,sizeof names-1);
    IDataObjectVtbl vt={.QueryGetData=available,.GetData=get_object};
    IDataObject object={&vt};
    IDataObject *obj=&object;
    AgTarget *target=shell.agency.target;
    IDropTarget *drop=&target->iface;
    POINTL inside={125,75},outside={50,75};
    DWORD effect=DROPEFFECT_COPY;
    CHECK(IDropTarget_DragEnter(drop,obj,0,outside,&effect)==S_OK && !effect && !shell.agency.hover);
    effect=DROPEFFECT_MOVE;
    CHECK(IDropTarget_DragOver(drop,0,inside,&effect)==S_OK && !effect);
    effect=DROPEFFECT_COPY|DROPEFFECT_MOVE;
    CHECK(IDropTarget_DragOver(drop,0,inside,&effect)==S_OK && effect==DROPEFFECT_COPY && shell.agency.hover);
    CHECK(IDropTarget_Drop(drop,obj,0,inside,&effect)==S_OK && effect==DROPEFFECT_COPY && !shell.agency.hover);
    expect(0,AG_PATHS,names,sizeof names-1);
    CHECK(IDropTarget_DragEnter(drop,obj,0,inside,&effect)==S_OK && effect==DROPEFFECT_COPY);
    agency_transfer_zone(host,202,100,40,300,260);
    CHECK(IDropTarget_Drop(drop,obj,0,inside,&effect)==S_OK && !effect && !shell.agency.drop.kind);
    agency_transfer_zone(host,101,100,40,300,260);
    ag_legacy_files(&shell,files());
    expect(0,AG_PATHS,names,sizeof names-1);

    BITMAPINFO bmp={0};
    bmp.bmiHeader.biSize=sizeof(BITMAPINFOHEADER);
    bmp.bmiHeader.biWidth=2;bmp.bmiHeader.biHeight=1;bmp.bmiHeader.biPlanes=1;bmp.bmiHeader.biBitCount=32;
    bmp.bmiHeader.biCompression=BI_RGB;bmp.bmiHeader.biSizeImage=8;
    DWORD *pixels=NULL;
    HBITMAP bitmap=CreateDIBSection(NULL,&bmp,DIB_RGB_COLORS,(void **)&pixels,NULL,0);
    CHECK(bitmap && pixels);
    pixels[0]=0x123456;pixels[1]=0xccaaff;
    put(CF_BITMAP,bitmap);
    uint8_t rgba[]={0x12,0x34,0x56,255,0xcc,0xaa,0xff,255};
    expect(1,AG_RGBA,rgba,sizeof rgba);

    FILE *file=NULL;
    CHECK(!fopen_s(&file,"assets/blood-agency.png","rb"));
    CHECK(file && !fseek(file,0,SEEK_END));
    long size=ftell(file);
    CHECK(size>0 && (unsigned long)size<AG_FILE_LIMIT);
    rewind(file);
    uint8_t *data=calloc(1,(size_t)size+7);
    CHECK(data && fread(data,1,size,file)==(size_t)size);
    fclose(file);
    put(RegisterClipboardFormatW(L"PNG"),memory(data,size+7));
    expect(1,AG_IMAGE,data,size);
    effect=DROPEFFECT_COPY;
    CHECK(IDropTarget_DragEnter(drop,obj,0,inside,&effect)==S_OK && effect==DROPEFFECT_COPY);
    CHECK(IDropTarget_Drop(drop,obj,0,inside,&effect)==S_OK && effect==DROPEFFECT_COPY);
    expect(0,AG_IMAGE,data,size);
    free(data);
    put(0,NULL);
    CHECK(shell.wakes>0);
    ag_unregister(&shell);
    DestroyWindow(shell.hwnd);
    puts("PASS Win32 in-memory clipboard DIB, PNG, UTF-16 files, OLE copy-only drops, room switching, WM_DROPFILES");
    return 0;
}
