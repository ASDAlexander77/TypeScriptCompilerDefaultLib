// The URI functions at every ASCII code and at characters of 2, 3 and 4 bytes, and in a long text (#235). Each result as
// Node gives it
function main() {
    let ascii = "";
    for (let i = 1; i < 128; i++) ascii += String.fromCharCode(i);
    const component = encodeURIComponent(ascii);
    const whole = encodeURI(ascii);
    assert(component.length == 239, "component " + component.length);
    assert(whole.length == 217, "whole " + whole.length);
    assert(component.substring(93) == "%20!%22%23%24%25%26'()*%2B%2C-.%2F0123456789%3A%3B%3C%3D%3E%3F%40ABCDEFGHIJKLMNOPQRSTUVWXYZ%5B%5C%5D%5E_%60abcdefghijklmnopqrstuvwxyz%7B%7C%7D~%7F", component.substring(93));
    assert(whole.substring(93) == "%20!%22#$%25&'()*+,-./0123456789:;%3C=%3E?@ABCDEFGHIJKLMNOPQRSTUVWXYZ%5B%5C%5D%5E_%60abcdefghijklmnopqrstuvwxyz%7B%7C%7D~%7F", whole.substring(93));
    assert(decodeURIComponent(component) == ascii && decodeURIComponent(whole) == ascii, "decoded");
    // decodeURI keeps the escapes of what encodeURI would not have made, as they are written
    assert(decodeURI(component) == decodeURI("%01") + ascii.substring(1, 34) + "%23%24%" + "%26'()*%2B%2C-.%2F0123456789%3A%3B<%3D>%3F%40" + ascii.substring(64), "decodeURI " + decodeURI(component));
    assert(decodeURI("%2f%2F%3a") == "%2f%2F%3a", "as written");

    const wide = "é€😀";
    assert(encodeURIComponent(wide) == "%C3%A9%E2%82%AC%F0%9F%98%80" && encodeURI(wide) == encodeURIComponent(wide), "wide");
    assert(decodeURIComponent(encodeURIComponent(wide)) == wide && decodeURI(encodeURI(wide)) == wide, "wide decoded");

    let long = "";
    for (let i = 0; i < 2000; i++) long += "a b/é=" + i + "&";
    const encoded = encodeURIComponent(long);
    assert(decodeURIComponent(encoded) == long, "long");
    assert(encoded.startsWith("a%20b%2F%C3%A9%3D0%26a") && encoded.endsWith("%3D1999%26"), "long encoded");

    const plain = "plain-text_1";
    const same = encodeURIComponent(plain);
    assert(same == plain && decodeURIComponent(plain) == plain, "plain");
    assert(decodeURIComponent("%41") == "A" && decodeURIComponent("%41%42c%43") == "ABcC", "short");
    print("ALL DONE");
}

main();
