#ifndef TSLANG_WRAPPERS_CURL_LINUX_H
#define TSLANG_WRAPPERS_CURL_LINUX_H

#include <curl/curl.h>
#include <dlfcn.h>
#include <mutex>

#include "stop.h"

// CURLOPT_QUICK_EXIT, by its number: the headers of curl before 7.87 have no name for it, and a libcurl that old
// refuses it. Without it curl waits for a name lookup that is still under way when the time is up.
static const CURLoption QUICK_EXIT = static_cast<CURLoption>(322);

// libcurl is loaded on the first request (GitHub #1212), not linked: every program linked libcurl and the ~30
// libraries it needs, a fetch or not (`print("hi")` loaded 36 libraries against 6). curl.h gives the types and
// constants only; the functions are looked up in libcurl.so.4, the name its ABI has kept since 2006. A program
// that never fetches does not need libcurl installed; one that does gets a failed response without it.
struct Curl
{
    CURL *(*easy_init)();
    CURLcode (*easy_setopt)(CURL *, CURLoption, ...);
    CURLcode (*easy_perform)(CURL *);
    CURLcode (*easy_getinfo)(CURL *, CURLINFO, ...);
    void (*easy_cleanup)(CURL *);
    // websocket_linux.cpp only
    CURLcode (*easy_send)(CURL *, const void *, size_t, size_t *);
    CURLcode (*easy_recv)(CURL *, void *, size_t, size_t *);
    struct curl_slist *(*slist_append)(struct curl_slist *, const char *);
    void (*slist_free_all)(struct curl_slist *);
};

static const Curl *loadCurl()
{
    static Curl curl;
    static bool loaded = false;
    static std::once_flag once;
    std::call_once(once, [] {
        void *handle = dlopen("libcurl.so.4", RTLD_NOW | RTLD_LOCAL);
        if (handle == nullptr)
        {
            handle = dlopen("libcurl.so", RTLD_NOW | RTLD_LOCAL);
        }

        if (handle == nullptr)
        {
            return;
        }

        curl.easy_init = reinterpret_cast<decltype(curl.easy_init)>(dlsym(handle, "curl_easy_init"));
        curl.easy_setopt = reinterpret_cast<decltype(curl.easy_setopt)>(dlsym(handle, "curl_easy_setopt"));
        curl.easy_perform = reinterpret_cast<decltype(curl.easy_perform)>(dlsym(handle, "curl_easy_perform"));
        curl.easy_getinfo = reinterpret_cast<decltype(curl.easy_getinfo)>(dlsym(handle, "curl_easy_getinfo"));
        curl.easy_cleanup = reinterpret_cast<decltype(curl.easy_cleanup)>(dlsym(handle, "curl_easy_cleanup"));
        curl.easy_send = reinterpret_cast<decltype(curl.easy_send)>(dlsym(handle, "curl_easy_send"));
        curl.easy_recv = reinterpret_cast<decltype(curl.easy_recv)>(dlsym(handle, "curl_easy_recv"));
        curl.slist_append = reinterpret_cast<decltype(curl.slist_append)>(dlsym(handle, "curl_slist_append"));
        curl.slist_free_all = reinterpret_cast<decltype(curl.slist_free_all)>(dlsym(handle, "curl_slist_free_all"));
        loaded = curl.easy_init && curl.easy_setopt && curl.easy_perform && curl.easy_getinfo && curl.easy_cleanup &&
                 curl.easy_send && curl.easy_recv && curl.slist_append && curl.slist_free_all;
    });

    return loaded ? &curl : nullptr;
}

// process.untilStopped: curl asks this once a second or more often, and gives up for anything but 0
static int onProgress(void *, curl_off_t, curl_off_t, curl_off_t, curl_off_t)
{
    return stop_pending() ? 1 : 0;
}

static void endOnStop(const Curl *lib, CURL *curl)
{
    if (!stop_watched())
        return;

    lib->easy_setopt(curl, CURLOPT_XFERINFOFUNCTION, onProgress);
    lib->easy_setopt(curl, CURLOPT_NOPROGRESS, 0L);
    lib->easy_setopt(curl, QUICK_EXIT, 1L);
}

#endif
