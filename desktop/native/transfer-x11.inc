// Use the shell's bounded X11 clipboard reader (including INCR) for both
// clipboard data and XdndSelection. Never ask a source to move/delete files.
UI_LINUX_INTERNAL void pump_x11(LinuxShell *s);

static void ag_x_setup(LinuxShell *s,X11ClipState *c) {
    AgX11 *a=&c->ag;
    const char *types[]={"text/uri-list","x-special/gnome-copied-files","image/png","image/jpeg","image/webp"};
    for (int i=0;i<5;i++) a->types[i]=intern(s->xcb,types[i]);
    a->enter=intern(s->xcb,"XdndEnter"); a->leave=intern(s->xcb,"XdndLeave");
    a->position=intern(s->xcb,"XdndPosition"); a->status=intern(s->xcb,"XdndStatus");
    a->drop=intern(s->xcb,"XdndDrop"); a->finish=intern(s->xcb,"XdndFinished");
    a->copy=intern(s->xcb,"XdndActionCopy");a->list=intern(s->xcb,"XdndTypeList");
    a->selection=intern(s->xcb,"XdndSelection");
    uint32_t version=5;
    xcb_change_property(s->xcb,XCB_PROP_MODE_REPLACE,s->xwin,intern(s->xcb,"XdndAware"),
                       XCB_ATOM_ATOM,32,1,&version);
}

static void ag_x_hover(LinuxShell *s,bool active) {
    if (active==s->agency.hover) return;
    s->agency.hover=active;
    ui_linux_push(s,(HostEvent){.kind=EV_TICK,.t_ns=mono_ns()});
}

static int ag_x_select(AgX11 *a,const xcb_atom_t *types,size_t count) {
    for (int i=0;i<5;i++) {
        for (size_t j=0;j<count;j++) if (a->types[i] && types[j]==a->types[i]) return i;
    }
    return -1;
}

static bool ag_x_read(LinuxShell *s,X11ClipState *c,xcb_atom_t selection,xcb_atom_t target,
                      xcb_timestamp_t time) {
    if (!c || c->reading || !target || !selection || !c->atom_prop) return false;
    xcb_delete_property(s->xcb,s->xwin,c->atom_prop);
    free(c->read_buf);
    c->read_buf=NULL;c->read_len=0;c->read_cap=0;
    c->reading=true;c->read_done=false;c->read_ok=false;c->read_incr=false;
    c->read_target=target;c->ag.read_selection=selection;
    xcb_convert_selection(s->xcb,s->xwin,selection,target,c->atom_prop,time);
    xcb_flush(s->xcb);
    uint64_t now=mono_ns(),end=now+1200000000ull,idle=now+220000000ull;
    size_t last=0;
    struct pollfd p={.fd=xcb_get_file_descriptor(s->xcb),.events=POLLIN};
    while (!c->read_done) {
        pump_x11(s);
        if (c->read_done || xcb_connection_has_error(s->xcb)) break;
        now=mono_ns();
        if (c->read_len!=last) { last=c->read_len;idle=now+220000000ull; }
        if (now>=end || now>=idle) break;
        if (poll(&p,1,15)<0 && errno!=EINTR) break;
        if (p.revents&(POLLERR|POLLHUP|POLLNVAL)) break;
    }
    c->reading=false;c->ag.read_selection=0;
    return c->read_done && c->read_ok && c->read_len && c->read_buf;
}

static void ag_x_take(LinuxShell *s,X11ClipState *c,AgPayload *p,uint64_t room,
                      xcb_atom_t selection,int type,xcb_timestamp_t time) {
    if (!ag_x_read(s,c,selection,c->ag.types[type],time)) { ag_problem(p,AG_BAD,room);return; }
    ag_store(p,type<2?AG_URIS:AG_IMAGE,c->read_buf,c->read_len,room);
    c->read_buf=NULL;c->read_len=0;c->read_cap=0;
}

static void ag_x_clipboard(LinuxShell *s,AgPayload *p,uint64_t room) {
    X11ClipState *c=x11_clip_find(s);
    if (!c || c->owns_sel || !ag_x_read(s,c,c->atom_clipboard,c->atom_targets,XCB_CURRENT_TIME)) return;
    if (c->read_len%sizeof(xcb_atom_t)) return;
    int type=ag_x_select(&c->ag,(const xcb_atom_t *)c->read_buf,c->read_len/sizeof(xcb_atom_t));
    if (type>=0) ag_x_take(s,c,p,room,c->atom_clipboard,type,XCB_CURRENT_TIME);
}

static void ag_x_reply(LinuxShell *s,AgX11 *a,xcb_atom_t type,bool ok) {
    xcb_client_message_event_t reply={.response_type=XCB_CLIENT_MESSAGE,.format=32,.window=a->source,.type=type};
    reply.data.data32[0]=s->xwin;
    reply.data.data32[1]=(ok?1u:0u)|(type==a->status?2u:0u);
    reply.data.data32[type==a->status?4:2]=ok?a->copy:XCB_ATOM_NONE;
    xcb_send_event(s->xcb,0,a->source,XCB_EVENT_MASK_NO_EVENT,(const char *)&reply);
    xcb_flush(s->xcb);
}

static void ag_x_client(LinuxShell *s,X11ClipState *c,const xcb_client_message_event_t *cm) {
    if (!c || cm->window!=s->xwin || cm->format!=32 || c->reading) return;
    AgX11 *a=&c->ag;
    const uint32_t *data=cm->data.data32;
    if (cm->type==a->enter) {
        ag_x_hover(s,false);
        a->source=data[0];a->room=s->agency.room;a->chosen=-1;
        if (!a->source || (data[1]>>24)<3) return;
        if (data[1]&1) {
            xcb_get_property_reply_t *r=xcb_get_property_reply(s->xcb,
                xcb_get_property(s->xcb,0,a->source,a->list,XCB_ATOM_ATOM,0,512),NULL);
            if (r && r->format==32 && r->type==XCB_ATOM_ATOM)
                a->chosen=ag_x_select(a,xcb_get_property_value(r),r->value_len);
            free(r);
        } else a->chosen=ag_x_select(a,data+2,3);
        return;
    }
    if (!a->source || data[0]!=a->source) return;
    if (cm->type==a->leave) {
        a->source=0;ag_x_hover(s,false);
    } else if (cm->type==a->position) {
        bool ok=false;
        if (a->chosen>=0 && a->room && a->room==s->agency.room) {
            xcb_translate_coordinates_reply_t *r=xcb_translate_coordinates_reply(s->xcb,
                xcb_translate_coordinates(s->xcb,s->xroot,s->xwin,(int16_t)(data[2]>>16),(int16_t)data[2]),NULL);
            float scale=effective_scale(s);
            if (r) ok=ag_inside(&s->agency,r->dst_x/scale,r->dst_y/scale);
            free(r);
        }
        ag_x_hover(s,ok);ag_x_reply(s,a,a->status,ok);
    } else if (cm->type==a->drop) {
        bool ok=s->agency.hover && a->chosen>=0 && a->room==s->agency.room;
        if (ok) {
            xcb_get_selection_owner_reply_t *owner=xcb_get_selection_owner_reply(s->xcb,xcb_get_selection_owner(s->xcb,a->selection),NULL);
            ok=owner && owner->owner==a->source;
            free(owner);
        }
        if (ok) {
            ag_x_take(s,c,&s->agency.drop,a->room,a->selection,a->chosen,data[2]);
            ok=s->agency.drop.length>0;
        }
        ag_x_reply(s,a,a->finish,ok);
        a->source=0;
        ag_x_hover(s,false);
    }
}
