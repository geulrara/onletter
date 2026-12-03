const prettier = require("prettier");
const { parsers } = require("prettier/plugins/postcss");

function collectEdits(nodes, css, edits) {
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
    if (ignored || !node.nodes?.length) continue;
    if (
      node.type === "css-rule" &&
      (node.selector?.nodes?.length > 1 || /^[.#]/.test(node.raws.selector)) &&
      node.nodes.every((child) => child.type === "css-decl")
    ) {
      const header = css.slice(startOffset, node.nodes[0].source.startOffset).trimEnd();
      const selectors = header.includes("/*") ? header : header.replace(/,[ \t]*\n[ \t]*/g, ", ");
      const declarations = node.nodes.map(({ source }) => css.slice(source.startOffset, source.endOffset));
      if (![selectors, ...declarations].some((part) => part.includes("\n"))) {
        edits.push({ start: startOffset, end: endOffset, value: `${selectors} ${declarations.join(" ")} }` });
        continue;
      }
    }
    collectEdits(node.nodes, css, edits);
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
        collectEdits(root.nodes, css, edits);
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
