#include <string>
#include <cstring>

#include "curl_linux.h"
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

// lib.generics.ts makes "fetch timed out" of it
static const int TIMED_OUT = -2;

// `timeout` is for all of it, in milliseconds; 0 is none, and curl's own limits are left.
extern "C" TSLANG_EXPORT HttpResponse *http_request(const char *method, const char *url, const char *headers,
                                                    const void *body, size_t bodyLength, int timeout)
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

    // or curl waits for the body the answer's Content-Length tells of
    if (strcmp(method, "HEAD") == 0)
        lib->easy_setopt(curl, CURLOPT_NOBODY, 1L);

    if (timeout > 0)
    {
        lib->easy_setopt(curl, CURLOPT_TIMEOUT_MS, static_cast<long>(timeout));
        // curl's own is 5 minutes, which may be less
        lib->easy_setopt(curl, CURLOPT_CONNECTTIMEOUT_MS, static_cast<long>(timeout));
        // CURLOPT_QUICK_EXIT, by its number, as the headers of curl before 7.87 have no name for it, and a libcurl
        // that old refuses it: or curl waits for a name lookup that is still under way when the time is up.
        lib->easy_setopt(curl, static_cast<CURLoption>(322), 1L);
    }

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
        response->errorCode = res == CURLE_OPERATION_TIMEDOUT ? TIMED_OUT : (int)res;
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

extern "C" TSLANG_EXPORT void http_response_body_copy_to(HttpResponse *r, void *buffer, size_t count)
{
    r->body.copy(static_cast<char *>(buffer), count);
}

extern "C" TSLANG_EXPORT void http_response_free(HttpResponse *r)
{
    delete r;
}
