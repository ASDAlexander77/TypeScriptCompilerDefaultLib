// not own: an interface value is not written there
// JSON.stringify on several threads at the same time: what one writes is not another's (#274)
class Pt { constructor(public x: number, public y: number) {} }
class Seg { constructor(public a: Pt, public b: Pt, public n: string) {} }
interface Named { name: string }
class Dog implements Named { constructor(public name: string, public age: number) {} }
function work(id: number) {
    let bad = 0;
    const want = `{"a":{"x":${id},"y":1},"b":{"x":2,"y":${id}},"n":"s${id}"}`; const wd = `[{"name":"d${id}","age":${id}}]`;
    for (let i = 0; i < 20000; i++) {
        try {
            const s = new Seg(new Pt(id, 1), new Pt(2, id), "s" + id);
            if (JSON.stringify(s) != want) bad++;
            const d: Named[] = [new Dog("d" + id, id)];
            if (JSON.stringify(d) != wd) bad++;
        } catch (e: Error) { bad++; }
    }
    return bad;
}
assert(work(1) == 0, "one thread");
const threads = [Thread.spawn(() => work(3)), Thread.spawn(() => work(4)), Thread.spawn(() => work(5)), Thread.spawn(() => work(6))];
let wrong = 0;
for (const thread of threads) wrong += thread.join();
assert(wrong == 0, "four threads");
print("ALL DONE");
