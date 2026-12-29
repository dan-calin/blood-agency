static void ag_clipboard(LinuxShell *s,AgPayload *p,uint64_t room) {
    if (s->kind==UI_SURFACE_WAYLAND) ag_wl_clipboard(s,p,room);
    if (s->kind==UI_SURFACE_XCB) ag_x_clipboard(s,p,room);
}
#include "transfer-api.inc"
