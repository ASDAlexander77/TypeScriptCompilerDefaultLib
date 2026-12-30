// `from` of a typed array makes a number of each text (#248)
function is(got: string, want: string) { assert(got === want, got + " for " + want); }
is(Uint8Array.from(["1", "2"]).join(), "1,2");
is(Float64Array.from(["1.5", "x"]).join(), "1.5,NaN");
is(Float32Array.from([1, 2.5]).join(), "1,2.5");
is(Int8Array.from([300]).join(), "44");
is(Uint8ClampedArray.from(["400", "2"]).join(), "255,2");
is(Float64Array.from(["1", "22"], s => s.length).join(), "1,2");
const mixed: (number | string)[] = [1, "2"];
is(Int32Array.from(mixed).join(), "1,2");
print("ALL DONE");
