// not own: -mm=own refuses the default JSX factory (an element keeps its children)
// The default JSX factory, __jsx_h, as a .tsx element calls it where the program declares no `h` of its own
// (`<p class="x">a</p>` is `h("p", { class: "x" }, "a")`): a JsxElement that prints as HTML. A tag that is a
// function is a component, called with what its parameters take; arrays among the children are flattened,
// null, undefined and booleans left out, text and attribute values escaped. `<>...</>` is __jsx_Fragment.

function check(condition: boolean, message: string) {
    if (!condition) {
        console.log("fail:", message);
        assert(false, message);
    }
}

function Item(props: { name: string }) {
    return __jsx_h("li", { class: "item" }, props.name);
}

function Card(props: { title: string }, children: any[]) {
    return __jsx_h("section", null, __jsx_h("h2", null, props.title), children);
}

function Rule() {
    return __jsx_h("hr", null);
}

function Count(props: { n: int }) {
    return "n=" + props.n;
}

function main() {
    check(`${__jsx_h("div", null)}` == "<div></div>", "an empty element");

    const names = ["a", "b<c"];
    const shown = false;
    const page = __jsx_h(Card, { title: "T & U" },
        __jsx_h("ul", { id: "list", hidden: false, disabled: true }, names.map(n => __jsx_h(Item, { name: n }))),
        shown && __jsx_h("b", null, "never"), null,
        __jsx_h(Rule, null), __jsx_h(Count, { n: 7 }),
        __jsx_h(__jsx_Fragment, null, "x", 1, "y"),
        __jsx_h("input", { value: "q\"r", className: "c" }));

    const html = `${page}`;
    print(html);
    check(html == "<section><h2>T &amp; U</h2><ul id=\"list\" disabled><li class=\"item\">a</li>"
        + "<li class=\"item\">b&lt;c</li></ul><hr>n=7x1y<input value=\"q&quot;r\" class=\"c\"></section>", "the page");
    check(String(page) == html, "String() as the template");
    check(page.tag == "section" && page.children.length == 6, "the component's element, its children as given");
    console.log("ALL DONE");
}
