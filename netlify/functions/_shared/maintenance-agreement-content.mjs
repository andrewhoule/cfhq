const inlineTypes = new Set(["text", "hardBreak"]);
const blockTypes = new Set(["paragraph", "heading", "bulletList", "orderedList", "listItem"]);
const allowedMarks = new Set(["bold", "italic"]);
const maxJsonLength = 40_000;
const maxTextLength = 24_000;
const maxNodes = 500;
const maxDepth = 12;

export const normalizeAgreementTitle = (value = "Untitled agreement") => {
  const title = typeof value === "string" ? value.trim() : "";
  if (!title || title.length > 120 || /[\r\n]/.test(title)) {
    throw new TypeError("Enter an agreement title of up to 120 characters.");
  }
  return title;
};

export const normalizeAgreementTerms = (value) => {
  let serialized;
  try {
    serialized = JSON.stringify(value);
  } catch {
    throw new TypeError("Agreement terms are invalid.");
  }
  if (typeof serialized !== "string" || serialized.length > maxJsonLength
    || !value || value.type !== "doc" || !Array.isArray(value.content)) {
    throw new TypeError("Agreement terms are invalid or too long.");
  }

  let nodeCount = 0;
  let textLength = 0;
  const normalize = (node, depth = 0) => {
    if (!node || typeof node !== "object" || Array.isArray(node) || depth > maxDepth) {
      throw new TypeError("Agreement terms contain invalid content.");
    }
    nodeCount += 1;
    if (nodeCount > maxNodes || typeof node.type !== "string") {
      throw new TypeError("Agreement terms contain too much content.");
    }

    if (node.type === "text") {
      if (typeof node.text !== "string") throw new TypeError("Agreement text is invalid.");
      textLength += node.text.length;
      if (textLength > maxTextLength) throw new TypeError("Agreement terms are too long.");
      const marks = Array.isArray(node.marks)
        ? node.marks.filter((mark) => allowedMarks.has(mark?.type)).map(({ type }) => ({ type }))
        : [];
      return { type: "text", text: node.text, ...(marks.length ? { marks } : {}) };
    }
    if (!inlineTypes.has(node.type) && !blockTypes.has(node.type) && node.type !== "doc") {
      throw new TypeError("Agreement terms contain an unsupported element.");
    }
    if (node.type === "hardBreak") return { type: "hardBreak" };
    if (!Array.isArray(node.content)) {
      if (node.type === "paragraph" || node.type === "heading") return { type: node.type, ...(node.type === "heading" ? { attrs: { level: 2 } } : {}) };
      throw new TypeError("Agreement terms contain an invalid section.");
    }

    const children = node.content.map((child) => normalize(child, depth + 1));
    if (node.type === "doc") return { type: "doc", content: children };
    if (node.type === "heading") return { type: "heading", attrs: { level: 2 }, content: children };
    return { type: node.type, content: children };
  };

  const normalized = normalize(value);
  if (!normalized.content.length || textLength === 0) {
    throw new TypeError("Add agreement terms before sending the signing link.");
  }
  return normalized;
};
