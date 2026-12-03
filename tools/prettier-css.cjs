const prettier = require("prettier");
const { parsers } = require("prettier/plugins/postcss");

function declarationText(node, css, printWidth) {
  const { startOffset, endOffset, start } = node.source;
  const value = css.slice(startOffset, endOffset);
  if (node.prop.startsWith("--") || value.includes("/*") || /\\\n/.test(value)) return value;
  const singleLine = value.replace(/[ \t]*\n[ \t]*/g, " ");
  return start.column - 1 + singleLine.length <= printWidth ? singleLine : value;
}

function collectEdits(nodes, css, edits, printWidth) {
  for (const [index, node] of nodes.entries()) {
    const previous = nodes[index - 1];
    const { startOffset, endOffset } = node.source;
    const ignored = previous?.type === "css-comment" && previous.text.trim() === "prettier-ignore";
    if (previous && node.type !== "css-comment") {
      const start = previous.source.endOffset;
      const gap = css.slice(start, startOffset);
      if (/^\s+$/.test(gap) && /\n\s*\n/.test(gap)) {
        edits.push({ start, end: startOffset, value: "\n" + gap.split("\n").at(-1) });
      }
    }
    if (ignored) continue;
    if (node.type === "css-decl") {
      const value = declarationText(node, css, printWidth);
      if (value !== css.slice(startOffset, endOffset)) edits.push({ start: startOffset, end: endOffset, value });
      continue;
    }
    if (!node.nodes?.length) continue;
    if (
      node.type === "css-rule" &&
      (node.selector?.nodes?.length > 1 || /^[.#]/.test(node.raws.selector))
    ) {
      const headerEnd = node.nodes[0].source.startOffset;
      const header = css.slice(startOffset, headerEnd);
      const selectors = header.includes("/*") ? header : header.replace(/,[ \t]*\n[ \t]*/g, ", ");
      if (node.nodes.every((child) => child.type === "css-decl")) {
        const declarations = node.nodes.map((child) => declarationText(child, css, printWidth));
        if (![selectors.trimEnd(), ...declarations].some((part) => part.includes("\n"))) {
          edits.push({ start: startOffset, end: endOffset, value: `${selectors.trimEnd()} ${declarations.join(" ")} }` });
          continue;
        }
      }
      if (selectors !== header) edits.push({ start: startOffset, end: headerEnd, value: selectors });
    }
    collectEdits(node.nodes, css, edits, printWidth);
  }
}

module.exports = {
  parsers: {
    "onletter-css": {
      astFormat: "onletter-css",
      locStart: () => 0,
      locEnd: (node) => node.css.length,
      async parse(text, options) {
        const css = await prettier.format(text, {
          parser: "css",
          printWidth: options.printWidth,
          tabWidth: options.tabWidth,
          useTabs: options.useTabs,
          endOfLine: "lf",
        });
        const root = await parsers.css.parse(css);
        const edits = [];
        collectEdits(root.nodes, css, edits, options.printWidth);
        // Apply edits from the end so earlier source offsets stay valid.
        let output = css;
        for (const { start, end, value } of edits.reverse()) {
          output = output.slice(0, start) + value + output.slice(end);
        }
        return { css: output };
      },
    },
  },
  printers: {
    "onletter-css": { print: (path) => path.node.css },
  },
};
