// Shared by the Win32 and Linux Blood shells. Only the window thread owns
// these buffers. No filesystem operations take place during a native drag.
#ifndef AGENCY_TRANSFER_H
#define AGENCY_TRANSFER_H
#include <stdint.h>
#include <string.h>
#include <stdlib.h>
#include <stdbool.h>
enum {
    AG_PATHS = 1, AG_URIS = 2, AG_IMAGE = 3, AG_RGBA = 4, AG_BAD = 5,
    AG_LIMIT = 6, AG_TEXT = 7
};
#define AG_FILE_LIMIT (1024u * 1024u * 1024u)
#define AG_PIXEL_LIMIT (25000000u)

typedef struct AgPayload {
    uint8_t *bytes;
    size_t length;
    uint64_t room;
    uint32_t kind, width, height;
} AgPayload;

typedef struct AgTransfers {
    AgPayload drop, paste;
    uint64_t room;
    float x,y,w,h;
    bool hover;
    void *target;
    bool registered, ole, legacy;
} AgTransfers;

static inline void ag_clear(AgPayload *p) {
    free(p->bytes);
    memset(p,0,sizeof *p);
}
static inline void ag_dispose(AgTransfers *a) {
    ag_clear(&a->drop);
    ag_clear(&a->paste);
}
static inline bool ag_inside(const AgTransfers *a, float x, float y) {
    return a->room && x >= a->x && y >= a->y && x < a->x+a->w && y < a->y+a->h;
}
static inline void ag_store(AgPayload *p, uint32_t kind, uint8_t *bytes, size_t length, uint64_t room) {
    ag_clear(p);
    p->bytes=bytes; p->length=length; p->kind=kind; p->room=room;
}
static inline void ag_problem(AgPayload *p, uint32_t kind, uint64_t room) {
    ag_store(p,kind,NULL,0,room);
}
static inline int ag_mime_rank(const char *mime) {
    if (!mime) return 0;
    if (!strcmp(mime,"text/uri-list")) return 6;
    if (!strcmp(mime,"x-special/gnome-copied-files")) return 5;
    if (!strcmp(mime,"image/png")) return 4;
    if (!strcmp(mime,"image/jpeg")) return 3;
    if (!strcmp(mime,"image/webp")) return 2;
    return 0;
}
static inline uint32_t ag_kind(int rank) { return rank>=5 ? AG_URIS : AG_IMAGE; }
#endif
