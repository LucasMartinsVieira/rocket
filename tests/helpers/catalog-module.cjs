const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

function load(file, dependencies = {}, globals = {}) {
  const exports = {};
  const source = fs.readFileSync(
    path.join(__dirname, "../../src", file),
    "utf8",
  );
  vm.runInNewContext(
    ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText,
    {
      exports,
      ...globals,
      require: (name) => {
        if (!Object.hasOwn(dependencies, name))
          throw new Error(`Missing dependency ${name} for ${file}`);
        return dependencies[name];
      },
    },
  );
  return exports;
}

exports.load = load;
exports.catalog = load("catalog.ts", { "./model": load("model.ts") });
