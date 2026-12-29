// The pinned Blood 0.0.25 host has no file drop dispatcher. Keep just the
// platform event hooks in this project's generated pkg/ui copy. Leave the
// compiler, upstream clone and installed Blood packages untouched.
import {readFileSync, writeFileSync, existsSync} from 'node:fs'
import {join} from 'node:path'
const ui='pkg/ui'
function save(file,value) {
  const path=join(ui,file)
  if (!existsSync(path) || readFileSync(path,'utf8')!==value) writeFileSync(path,value)
}
function copy(file,to) {
  save(to+'/'+file,readFileSync('desktop/native/'+file,'utf8').replaceAll('\r\n','\n'))
}
function patch(file,hooks) {
  let text=readFileSync(join(ui,file),'utf8').replaceAll('\r\n','\n')
  for(const [anchor,updated] of hooks) {
    if(text.includes(updated))continue
    if(text.split(anchor).length!==2)throw Error('Unexpected Blood host in '+file+' at '+anchor.slice(0,60))
    text=text.replace(anchor,()=>updated)
  }
  save(file,text)
}
for(const file of ['transfer.h','transfer-api.inc','transfer-win.inc']) copy(file,'win')
patch('win/shell_win.c',[
  ['typedef struct WinShell {','#include "transfer.h"\ntypedef struct WinShell {\n    AgTransfers agency;'],
  ['static LRESULT CALLBACK blood_win_wndproc(HWND hwnd, UINT msg, WPARAM wp, LPARAM lp) {',
    '#include "transfer-win.inc"\nstatic LRESULT CALLBACK blood_win_wndproc(HWND hwnd, UINT msg, WPARAM wp, LPARAM lp) {'],
  ['        case WM_MOUSEMOVE: {','        case WM_DROPFILES: ag_legacy_files(s,(HDROP)wp); return 0;\n        case WM_MOUSEMOVE: {'],
  ['    if (s->hwnd) {\n        DestroyWindow(s->hwnd);','    ag_unregister(s);\n    if (s->hwnd) {\n        DestroyWindow(s->hwnd);']
])
for(const file of ['transfer.h','transfer-api.inc','transfer-x11.inc','transfer-wayland.inc','transfer-linux.inc']) copy(file,'linux')
patch('linux/shell_linux.h',[
  ['typedef struct LinuxShell {','#include "transfer.h"\ntypedef struct LinuxShell {\n    AgTransfers agency;']
])
patch('linux/shell_linux.c',[
  ['#include "x11_linux.c"','#include "x11_linux.c"\n#include "transfer-linux.inc"'],
  ['    free(s->icon_clips);','    free(s->icon_clips);\n    ag_dispose(&s->agency);']
])
patch('linux/x11_linux.c',[
  ['typedef struct X11ClipState {',[
    'typedef struct AgX11 {',
    '    xcb_atom_t types[5],enter,leave,position,status,drop,finish,copy,list,selection,read_selection;',
    '    xcb_window_t source;',
    '    int chosen;',
    '    uint64_t room;',
    '} AgX11;',
    'typedef struct X11ClipState {',
    '    AgX11 ag;'
  ].join('\n')],
  ['    if (r->format != 8u || vlen < 0) {','    if ((cs->read_target==cs->atom_targets ? (r->format!=32u || r->type!=XCB_ATOM_ATOM) : r->format!=8u) || vlen < 0) {'],
  ['static void x11_set_identity(LinuxShell *s) {','#include "transfer-x11.inc"\nstatic void x11_set_identity(LinuxShell *s) {'],
  ['        cs->atom_incr = intern(s->xcb, "INCR");','        cs->atom_incr = intern(s->xcb, "INCR");\n        ag_x_setup(s,cs);'],
  ['            const xcb_client_message_event_t *cm = (const xcb_client_message_event_t *)ev;', '            const xcb_client_message_event_t *cm = (const xcb_client_message_event_t *)ev;\n            ag_x_client(s,cs,cm);'],
  ['sn->selection == cs->atom_clipboard && sn->requestor == s->xwin','sn->selection == (cs->ag.read_selection ? cs->ag.read_selection : cs->atom_clipboard) && sn->requestor == s->xwin'],
  ['if (sn->property == XCB_ATOM_NONE) {','if (sn->property != cs->atom_prop) {']
])
const wl='linux/wayland_linux.c'
const contents=readFileSync(join(ui,wl),'utf8').replaceAll('\r\n','\n')
const begin=contents.indexOf('static void wl_clip_dd_enter(')
const end=contents.indexOf('static void wl_clip_dd_selection(')
if(begin>=0 && end>begin)save(wl,contents.slice(0,begin)+'#include "transfer-wayland.inc"\n\n'+contents.slice(end))
else if(!contents.includes('#include "transfer-wayland.inc"'))throw Error('Unexpected Wayland drag hooks')
patch(wl,[
  ['typedef struct WlClipOffer {','typedef struct WlClipOffer {\n    char transfer[WL_CLIP_MIME_CAP];'],
  ['typedef struct WlClipState {','typedef struct WlClipState {\n    char transfer[WL_CLIP_MIME_CAP], drag_mime[WL_CLIP_MIME_CAP];\n    uint32_t drag_serial;\n    uint64_t drag_room;'],
  ['static void wl_clip_offer_ev(void *d, struct wl_data_offer *offer, const char *mime) {','static void ag_wl_mime(char *,const char *);\nstatic void wl_clip_offer_ev(void *d, struct wl_data_offer *offer, const char *mime) {'],
  ['            wl_clip_record_mime(cs->pending_offers[i].mime,','            ag_wl_mime(cs->pending_offers[i].transfer,mime);\n            wl_clip_record_mime(cs->pending_offers[i].mime,'],
  ['        wl_clip_record_mime(cs->sel_mime,','        ag_wl_mime(cs->transfer,mime);\n        wl_clip_record_mime(cs->sel_mime,'],
  ['    if (cs->sel_offer && cs->sel_offer != id) wl_data_offer_destroy(cs->sel_offer);', '    ag_wl_pending(cs,id,cs->transfer);\n    if (cs->sel_offer && cs->sel_offer != id) wl_data_offer_destroy(cs->sel_offer);']
])

// The pinned UI places the caret only on Down. Extend the active field's
// selection on captured movement, including the last coalesced pointer event.
// Keep upstream revision, clipping, glyph-stop and grapheme handling intact.
const hit='sync_field_eph(mut w, id, ui.FieldSelection { anchor: off.to_u64(), caret: off.to_u64() })'
const anchor='sync_field_eph(mut w, id, ui.FieldSelection { anchor: extend ?? off.to_u64(), caret: off.to_u64() })'
patch('slab/field.blood',[
  ['x: f32, keep: Option<ui.FieldSelection>) -> bool {','x: f32, keep: Option<ui.FieldSelection>, extend: Option<u64> = .None) -> bool {'],
  ['return '+hit+' || canceled','return '+anchor+' || canceled'],
  ['\n    '+hit+' || canceled','\n    '+anchor+' || canceled']
])
const input='fn input_begin<Msg: std.Clone>(mut w: Scene<Msg>, ev: Input, serial: u64) -> InputPlan<Msg> {'
const selection=`/// Current pointer and keyboard selection for a custom clipboard handler.
pub fn Scene.field_cursor<Msg>(w: ui.Scene<Msg>, id: ui.Id) -> Option<ui.FieldSelection> {
    if w.eph.focus != id { return .None }
    ui.engine.prior_field_sel(w, id)
}

priv fn extend_captured_field<Msg>(mut w: ui.Scene<Msg>, x: f32) -> bool {
    if w.eph.drag is .Some(_) || !std.f32.is_finite(x) || x == w.eph.pointer_x { return false }
    let .Some(held) = w.eph.grip else { return false }
    let id = w.eph.press
    if id.is_none() || id != w.eph.focus || id.bits != held.target.owner.key { return false }
    let .Some(owner) = w.eph.focus_owner else { return false }
    if owner != held.target.owner || w.eph.preedit is .Some(_) { return false }
    let .Some(sel) = ui.engine.prior_field_sel(w, id) else { return false }
    ui.engine.place_field_hit(mut w, id, x, .Some(sel), .Some(sel.anchor))
}

`
patch('step.blood',[
  [input,selection+input],
  ['if serial != w.eph.grip_serial { return .Skip }','if serial != w.eph.grip_serial { return .Skip }\n            let _ = extend_captured_field(mut w, x)'],
  ['            w.eph.pointer_x = x\n            w.eph.pointer_y = y\n            let moved = w.eph.hover_to(pick_hover_id(w, x, y))',
   '            let selecting = extend_captured_field(mut w, x)\n            w.eph.pointer_x = x\n            w.eph.pointer_y = y\n            let moved = w.eph.hover_to(pick_hover_id(w, x, y))'],
  ['                (hover_need, .Done)\n            }\n        }\n        ui.Input.Down',`                if selecting { w.hover_only_paint = false }
                (hover_need.join(paint_if(selecting)), .Done)
            }
        }
        ui.Input.Down`]
])
