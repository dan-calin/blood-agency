// Xdnd v5 source for a private Xvfb test. It never changes CLIPBOARD.
#include <X11/Xatom.h>
#include <X11/Xlib.h>
#include <assert.h>
#include <stdlib.h>
#include <string.h>
#include <stdio.h>
#include <unistd.h>

static Display *d;
static Window target,source;
static Atom atom(const char *s) { return XInternAtom(d,s,False); }
static void send_dnd(const char *name,long a,long b,long c,long e) {
    XEvent ev={0};
    ev.xclient.type=ClientMessage;
    ev.xclient.window=target;
    ev.xclient.message_type=atom(name);
    ev.xclient.format=32;
    ev.xclient.data.l[0]=source;ev.xclient.data.l[1]=a;
    ev.xclient.data.l[2]=b;ev.xclient.data.l[3]=c;ev.xclient.data.l[4]=e;
    assert(XSendEvent(d,target,False,NoEventMask,&ev));
    XFlush(d);
}
int main(int argc,char **argv) {
    assert(argc==5 && !strcmp(argv[1],"--private-xvfb"));
    alarm(5);
    d=XOpenDisplay(NULL);assert(d);
    target=strtoul(argv[2],NULL,10);
    char *title=NULL;
    assert(XFetchName(d,target,&title) && title && !strncmp(title,"Blood Agency",12));
    XFree(title);
    Window root=DefaultRootWindow(d);
    source=XCreateSimpleWindow(d,root,1400,860,15,15,0,0,0);
    Atom actual;int width;unsigned long n,rem;unsigned char *prop=NULL;
    assert(XGetWindowProperty(d,target,atom("XdndAware"),0,1,False,XA_ATOM,&actual,&width,&n,&rem,&prop)==Success);
    assert(prop && width==32 && n==1 && *(long *)prop==5);
    XFree(prop);
    Atom sel=atom("XdndSelection"),uri=atom("text/uri-list");
    XSetSelectionOwner(d,sel,source,CurrentTime);
    assert(XGetSelectionOwner(d,sel)==source);
    const int allowed=!strcmp(argv[3],"accept");
    const int x=allowed?500:32;
    const int y=360;
    int rx,ry;Window unused;
    assert(XTranslateCoordinates(d,target,root,x,y,&rx,&ry,&unused));
    XMapWindow(d,source);
    send_dnd("XdndEnter",5L<<24,uri,0,0);
    send_dnd("XdndPosition",0,((rx&65535L)<<16)|(ry&65535L),CurrentTime,atom("XdndActionCopy"));
    int requests=0;
    for (;;) {
        XEvent ev;XNextEvent(d,&ev);
        if (ev.type==ClientMessage && ev.xclient.message_type==atom("XdndStatus")) {
            assert(allowed==!!(ev.xclient.data.l[1]&1));
            if(!allowed) {send_dnd("XdndLeave",0,0,0,0);break;}
            assert(ev.xclient.data.l[4]==(long)atom("XdndActionCopy"));
            usleep(180000);
            send_dnd("XdndDrop",0,CurrentTime,0,0);
        } else if (ev.type==SelectionRequest) {
            XSelectionRequestEvent *req=&ev.xselectionrequest;
            assert(allowed && req->requestor==target && req->selection==sel && req->target==uri && req->property!=None);
            assert(++requests==1);
            XChangeProperty(d,target,req->property,uri,8,PropModeReplace,(const unsigned char *)argv[4],(int)strlen(argv[4]));
            XEvent reply={0};
            reply.xselection=(XSelectionEvent){.type=SelectionNotify,.display=d,.requestor=target,.selection=sel,
                .target=uri,.property=req->property,.time=req->time};
            assert(XSendEvent(d,target,False,NoEventMask,&reply));
            XFlush(d);
        } else if (ev.type==ClientMessage && ev.xclient.message_type==atom("XdndFinished")) {
            assert(allowed && requests==1 && (ev.xclient.data.l[1]&1));
            assert(ev.xclient.data.l[2]==(long)atom("XdndActionCopy"));
            break;
        }
    }
    XDestroyWindow(d,source);
    XCloseDisplay(d);
    puts(allowed?"accepted":"rejected");
    return 0;
}
