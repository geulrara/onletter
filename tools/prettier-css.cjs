const prettier = require("prettier");
const { parsers } = require("prettier/plugins/postcss");

function declarationText(node, css, printWidth) {
  const { startOffset, endOffset, start } = node.source;
  const value = css.slice(startOffset, endOffset);
  if (node.prop.startsWith("--") || value.includes("/*") || /\\\n/.test(value)) return value;
  const singleLine = value.replace(/[ \t]*\n[ \t]*/g, " ");
  const hasUrl = /^\s*:\s*url\(/i.test(value.slice(node.prop.length));
  return hasUrl || start.column - 1 + singleLine.length <= printWidth ? singleLine : value;
}

function hasOrderDependentDeclarations(nodes) {
  const properties = nodes.map(({ prop }) => {
    if (prop.startsWith("--")) return prop;
    const name = prop.toLowerCase().replace(/^-(webkit|moz|ms|o)-/, "");
    if (["top", "right", "bottom", "left"].includes(name)) return `inset-${name}`;
    if (name.startsWith("grid-") && name.endsWith("gap")) return name.slice(5);
    return name;
  });

  return properties.some((property, index) =>
    properties.slice(0, index).some((previous) => {
      if (property === previous) return true;
      if (property.startsWith("--") || previous.startsWith("--")) return false;
      if (property === "all" || previous === "all") return true;
      const [shorter, longer] = property.length < previous.length ? [property, previous] : [previous, property];
      if (longer.startsWith(`${shorter}-`)) {
        // These related properties are independent of the shorthand.
        return longer !== "outline-offset" && !(shorter === "border" && longer === "border-radius");
      }

      // Logical and physical declarations can write to the same edge.
      const edgeFamily = /^(border|inset|margin|padding|scroll-margin|scroll-padding)-/;
      const family = property.match(edgeFamily)?.[1];
      if (family && family === previous.match(edgeFamily)?.[1]) {
        const logical = /-(block|inline)(-|$)/;
        if (logical.test(property) !== logical.test(previous)) return true;
        if (family === "border") {
          const edge = /-(top|right|bottom|left|block|inline)(-|$)/;
          const component = /-(color|style|width)$/;
          return (
            (edge.test(property) && !component.test(property) && !edge.test(previous) && component.test(previous)) ||
            (edge.test(previous) && !component.test(previous) && !edge.test(property) && component.test(property))
          );
        }
      }
      const [shorthand, longhand] =
        property.startsWith("place-") || property === "flex-flow" ? [property, previous] : [previous, property];
      if (shorthand === "flex-flow") return longhand === "flex-direction" || longhand === "flex-wrap";
      if (!shorthand.startsWith("place-")) return false;
      const alignment = shorthand.slice(6);
      return longhand === `align-${alignment}` || longhand === `justify-${alignment}`;
    }),
  );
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
    if (node.type === "css-rule") {
      const headerEnd = node.nodes[0].source.startOffset;
      const header = css.slice(startOffset, headerEnd);
      const selectors = header.includes("/*") ? header : header.replace(/,[ \t]*\n[ \t]*/g, ", ");
      if (node.nodes.every((child) => child.type === "css-decl") && !hasOrderDependentDeclarations(node.nodes)) {
        const declarations = node.nodes.map((child) => declarationText(child, css, printWidth));
        if (![selectors.trimEnd(), ...declarations].some((part) => part.includes("\n"))) {
          edits.push({
            start: startOffset,
            end: endOffset,
            value: `${selectors.trimEnd()} ${declarations.join(" ")} }`,
          });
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
