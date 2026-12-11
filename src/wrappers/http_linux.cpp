#include <curl/curl.h>
#include <dlfcn.h>
#include <mutex>
#include <string>
#include <cstring>

#include "tslang_export.h"

// Opaque handle wrapping a completed HTTP exchange; mirrors http.cpp (Windows/WinHTTP)
// so lib.ts can call the same http_* functions on either platform.
struct HttpResponse
{
    bool success = false;
    int errorCode = 0;
    int statusCode = 0;
    std::string headers;
    std::string body;
};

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
        curl.slist_append = reinterpret_cast<decltype(curl.slist_append)>(dlsym(handle, "curl_slist_append"));
        curl.slist_free_all = reinterpret_cast<decltype(curl.slist_free_all)>(dlsym(handle, "curl_slist_free_all"));
        loaded = curl.easy_init && curl.easy_setopt && curl.easy_perform && curl.easy_getinfo && curl.easy_cleanup &&
                 curl.slist_append && curl.slist_free_all;
    });

    return loaded ? &curl : nullptr;
}

static size_t writeBody(char *ptr, size_t size, size_t nmemb, void *userdata)
{
    auto *response = static_cast<HttpResponse *>(userdata);
    response->body.append(ptr, size * nmemb);
    return size * nmemb;
}

static size_t writeHeaders(char *ptr, size_t size, size_t nmemb, void *userdata)
{
    auto *response = static_cast<HttpResponse *>(userdata);
    response->headers.append(ptr, size * nmemb);
    return size * nmemb;
}

extern "C" TSLANG_EXPORT HttpResponse *http_request(const char *method, const char *url, const char *headers, const char *body, size_t bodyLength)
{
    auto *response = new HttpResponse();

    // no libcurl to load: a failed request, as one curl could not start
    const Curl *lib = loadCurl();
    if (lib == nullptr)
    {
        response->errorCode = CURLE_FAILED_INIT;
        return response;
    }

    CURL *curl = lib->easy_init();
    if (curl == nullptr)
    {
        response->errorCode = -1;
        return response;
    }

    lib->easy_setopt(curl, CURLOPT_URL, url);
    lib->easy_setopt(curl, CURLOPT_CUSTOMREQUEST, method);
    lib->easy_setopt(curl, CURLOPT_FOLLOWLOCATION, 1L);
    lib->easy_setopt(curl, CURLOPT_WRITEFUNCTION, writeBody);
    lib->easy_setopt(curl, CURLOPT_WRITEDATA, response);
    lib->easy_setopt(curl, CURLOPT_HEADERFUNCTION, writeHeaders);
    lib->easy_setopt(curl, CURLOPT_HEADERDATA, response);

    if (bodyLength > 0)
    {
        lib->easy_setopt(curl, CURLOPT_POSTFIELDS, body);
        lib->easy_setopt(curl, CURLOPT_POSTFIELDSIZE, (long)bodyLength);
    }

    struct curl_slist *headerList = nullptr;
    if (headers != nullptr && headers[0] != '\0')
    {
        std::string headerStr(headers);
        size_t pos = 0;
        while (pos < headerStr.size())
        {
            size_t next = headerStr.find("\r\n", pos);
            if (next == std::string::npos)
                next = headerStr.size();
            if (next > pos)
                headerList = lib->slist_append(headerList, headerStr.substr(pos, next - pos).c_str());
            pos = next + 2;
        }

        if (headerList != nullptr)
            lib->easy_setopt(curl, CURLOPT_HTTPHEADER, headerList);
    }

    CURLcode res = lib->easy_perform(curl);
    if (res == CURLE_OK)
    {
        long statusCode = 0;
        lib->easy_getinfo(curl, CURLINFO_RESPONSE_CODE, &statusCode);
        response->statusCode = (int)statusCode;
        response->success = true;
    }
    else
    {
        response->errorCode = (int)res;
    }

    if (headerList != nullptr)
        lib->slist_free_all(headerList);
    lib->easy_cleanup(curl);

    return response;
}

extern "C" TSLANG_EXPORT bool http_response_success(HttpResponse *r)
{
    return r->success;
}

extern "C" TSLANG_EXPORT int http_response_error_code(HttpResponse *r)
{
    return r->errorCode;
}

extern "C" TSLANG_EXPORT int http_response_status(HttpResponse *r)
{
    return r->statusCode;
}

extern "C" TSLANG_EXPORT size_t http_response_headers_length(HttpResponse *r)
{
    return r->headers.size();
}

extern "C" TSLANG_EXPORT void http_response_headers_copy_to(HttpResponse *r, char *buffer, size_t count)
{
    r->headers.copy(buffer, count);
}

extern "C" TSLANG_EXPORT size_t http_response_body_length(HttpResponse *r)
{
    return r->body.size();
}

extern "C" TSLANG_EXPORT void http_response_body_copy_to(HttpResponse *r, char *buffer, size_t count)
{
    r->body.copy(buffer, count);
}

extern "C" TSLANG_EXPORT void http_response_free(HttpResponse *r)
{
    delete r;
}
