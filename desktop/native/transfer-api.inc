// The Blood app sets the exact current chat rectangle on the host. The room
// check also discards a drop if navigation was processed in the same frame.
uint64_t agency_transfer_zone(uint64_t host,uint64_t room,float x,float y,float w,float h) {
    BORROW_SHELL(s,host);
    if (!s) return 0;
    AgTransfers *a=&s->agency;
    if (a->room!=room || !room) {
        a->hover=false;
        ag_clear(&a->drop);
    }
    a->room=room; a->x=x; a->y=y; a->w=w; a->h=h;
#ifdef _WIN32
    if (room && !a->registered && !a->legacy) ag_register(s);
#endif
    return (a->drop.kind?1u:0u) | (a->hover?2u:0u);
}

uint64_t agency_transfer_read(uint64_t host,uint64_t room,uint64_t clip,
        uint64_t *kind,uint64_t *width,uint64_t *height) {
    BORROW_SHELL(s,host);
    if (!s || !kind || !width || !height || !room) return 0;
    AgPayload *p=clip ? &s->agency.paste : &s->agency.drop;
    if (clip) {
        ag_clear(p);
        ag_clipboard(s,p,room);
    }
    if (room!=p->room) { ag_clear(p);return 0; }
    *kind=p->kind; *width=p->width; *height=p->height;
    uint64_t len=p->length;
    if (!len) ag_clear(p);
    return len;
}

uint64_t agency_transfer_copy(uint64_t host,uint64_t clip,uint8_t *out,uint64_t capacity) {
    BORROW_SHELL(s,host);
    if (!s) return 0;
    AgPayload *p=clip ? &s->agency.paste : &s->agency.drop;
    uint64_t n=p->length;
    if (out && p->bytes && n>0 && n==capacity) memcpy(out,p->bytes,(size_t)n);
    else n=0;
    ag_clear(p);
    return n;
}
