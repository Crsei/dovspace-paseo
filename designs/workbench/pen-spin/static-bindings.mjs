import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";

// MuJoCo 3.15.0's prebuilt Emscripten glue specializes two JS wrappers with
// new Function(). Use the same embind / emval calling conventions in closures
// instead. Keep the upstream distribution, Wasm, model and policy untouched.
function replaceSection(source, start, end, replacement) {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from);
  assert(from >= 0 && to > from);
  return source.slice(0, from) + replacement + source.slice(to);
}

export const staticBindings = {
  name: "mujoco-static-bindings",
  setup(build) {
    build.onLoad({ filter: /\/mujoco\/mujoco\.js$/ }, ({ path }) => {
      const source = readFileSync(path, "utf8");
      assert.equal(
        createHash("sha256").update(source).digest("hex"),
        "a5d5f00c4c16d327cf8275f88ddd47c857a5e9baec8ca4174d676fe299267a0c",
        "Review the embind ABI before updating MuJoCo",
      );
      const embind = replaceSection(
        source,
        "var closureArgs = [humanName,",
        "return createNamedFunction(humanName, invokerFn);",
        `const first = isClassMethodFunc ? 1 : 2;
        function invokerFn(...params) {
          checkArgCount(params.length, minArgs, expectedArgCount, humanName, throwBindingError);
          const stack = needsDestructorStack ? [] : null;
          const wire = [];
          for (let i = first; i < argCount; ++i) {
            wire.push(argTypes[i].toWireType(stack, i === 1 ? this : params[i - 2]));
          }
          const result = cppInvokerFunc(cppTargetFunc, ...wire);
          if (stack) runDestructors(stack);
          else for (let i = first; i < argCount; ++i) {
            const destroy = argTypes[i].destructorFunction;
            if (destroy) destroy(wire[i - first]);
          }
          if (returns) return argTypes[0].fromWireType(result);
        }
        `,
      );
      const contents = replaceSection(
        embind,
        "argCount--; // remove the shifted off return type",
        "var functionName = \x60methodCaller",
        `function invokerFunction(obj, func, destructorsRef, ptr) {
          const params = types.map(type => {
            const value = type.readValueFromPointer(ptr);
            ptr += type.argPackAdvance;
            return value;
          });
          const result = kind === 1
            ? Reflect.construct(func, params)
            : Reflect.apply(func, kind === 0 ? obj : params.shift(), params);
          if (!retType.isVoid) return emval_returnValue(retType, destructorsRef, result);
        }
        `,
      );
      assert.doesNotMatch(contents, /new Function\(/);
      return { contents, loader: "js" };
    });
  },
};
