// not own: Object.keys of a value of type `object` is read at run time, as of an `any`, which -mm=own refuses
// Object.keys of a value of type `object`: its keys are known at run time only (TSLANG 229). It was "its keys are
// not known".
class C { x = 1; y = "q"; }
function main() {
    const o: object = { a: 1, b: "x" };
    const keys = Object.keys(o);
    assert(keys.length == 2 && keys[0] == "a" && keys[1] == "b", "keys of an object literal as object");
    const c: object = new C();
    assert(Object.keys(c).length == 2, "keys of a class instance as object");
    console.log("ALL DONE");
}
