// The pinned host binds wl_data_device_manager v2, where drag offers are
// copy-only. Keep text and file/image offers separate, so ordinary text
// fields continue to request text and never open a pasted path.
static uint8_t *wl_clip_read_fd(int fd,size_t *out_len);
static bool wl_clip_flush_receive(LinuxShell *s,int read_fd);

static void ag_wl_mime(char *out,const char *mime) {
    if (ag_mime_rank(mime)>ag_mime_rank(out)) memcpy(out,mime,strlen(mime)+1);
}
static void ag_wl_pending(WlClipState *cs,struct wl_data_offer *offer,char *out) {
    out[0]=0;
    for (uint32_t i=0;offer && i<WL_CLIP_PENDING_CAP;i++) {
        if (cs->pending_offers[i].offer==offer)
            ag_wl_mime(out,cs->pending_offers[i].transfer);
    }
}
static void ag_wl_receive(LinuxShell *s,struct wl_data_offer *offer,const char *mime,AgPayload *p,uint64_t room) {
    int rank=ag_mime_rank(mime);
    if (!offer || !rank) return;
    int fds[2];
    if (pipe(fds)<0) { ag_problem(p,AG_BAD,room);return; }
    int flags=fcntl(fds[0],F_GETFL,0);
    if (flags<0 || fcntl(fds[0],F_SETFL,flags|O_NONBLOCK)<0) {
        close(fds[0]);close(fds[1]);ag_problem(p,AG_BAD,room);return;
    }
    (void)fcntl(fds[0],F_SETFD,FD_CLOEXEC);(void)fcntl(fds[1],F_SETFD,FD_CLOEXEC);
    wl_data_offer_receive(offer,mime,fds[1]);
    close(fds[1]);
    if (!wl_clip_flush_receive(s,fds[0])) { ag_problem(p,AG_BAD,room);return; }
    size_t len=0;
    uint8_t *data=wl_clip_read_fd(fds[0],&len);
    close(fds[0]);
    if (!data || !len) { free(data);ag_problem(p,AG_BAD,room);return; }
    ag_store(p,ag_kind(rank),data,len,room);
}
static void ag_wl_clipboard(LinuxShell *s,AgPayload *p,uint64_t room) {
    WlClipState *c=wl_clip_find(s);
    if (c && !c->owns_sel) ag_wl_receive(s,c->sel_offer,c->transfer,p,room);
}
static void ag_wl_feedback(WlClipState *cs,bool inside) {
    LinuxShell *s=(LinuxShell *)cs->owner;
    if (s->agency.hover!=inside) {
        s->agency.hover=inside;
        ui_linux_push(s,(HostEvent){.kind=EV_TICK,.t_ns=mono_ns()});
    }
}
static void ag_wl_position(WlClipState *cs,wl_fixed_t x,wl_fixed_t y,bool force) {
    if (!cs || !cs->dnd_offer) return;
    LinuxShell *s=(LinuxShell *)cs->owner;
    float scale=s->ui_scale>0 ? s->ui_scale : 1;
    bool inside=cs->drag_room==s->agency.room && cs->drag_mime[0] &&
        ag_inside(&s->agency,wl_fixed_to_double(x)/scale,wl_fixed_to_double(y)/scale);
    if (force || inside!=s->agency.hover)
        wl_data_offer_accept(cs->dnd_offer,cs->drag_serial,inside?cs->drag_mime:NULL);
    ag_wl_feedback(cs,inside);
}
static void wl_clip_dd_enter(void *d,struct wl_data_device *dev,uint32_t ser,struct wl_surface *sf,wl_fixed_t x,wl_fixed_t y,struct wl_data_offer *id) {
    (void)dev;
    WlClipState *cs=d;
    if (!cs) { if (id) wl_data_offer_destroy(id);return; }
    if (cs->dnd_offer && cs->dnd_offer!=id) wl_data_offer_destroy(cs->dnd_offer);
    cs->dnd_offer=id;cs->drag_serial=ser;
    cs->drag_room=sf==cs->owner->wl_surf ? cs->owner->agency.room : 0;
    ag_wl_pending(cs,id,cs->drag_mime);
    if (id) {
        (void)wl_clip_take_pending(cs,id,NULL,NULL);
        ag_wl_position(cs,x,y,true);
    }
}
static void wl_clip_dd_leave(void *d,struct wl_data_device *dev) {
    (void)dev;
    WlClipState *cs=d;
    if (!cs) return;
    if (cs->dnd_offer) wl_data_offer_destroy(cs->dnd_offer);
    cs->dnd_offer=NULL;cs->drag_room=0;cs->drag_mime[0]=0;
    ag_wl_feedback(cs,false);
}
static void wl_clip_dd_motion(void *d,struct wl_data_device *dev,uint32_t tm,wl_fixed_t x,wl_fixed_t y) {
    (void)dev;(void)tm;ag_wl_position(d,x,y,false);
}
static void wl_clip_dd_drop(void *d,struct wl_data_device *dev) {
    WlClipState *cs=d;
    if (!cs) return;
    LinuxShell *s=(LinuxShell *)cs->owner;
    if (cs->drag_room && cs->drag_room==s->agency.room && s->agency.hover)
        ag_wl_receive(s,cs->dnd_offer,cs->drag_mime,&s->agency.drop,cs->drag_room);
    wl_clip_dd_leave(d,dev);
}
