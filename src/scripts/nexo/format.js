// Deliberately small subset: never parse HTML, attributes, images or URLs.
function inline(parent, text) {
  const emphasis =
    /\*\*([^*\n]+)\*\*|__([^_\n]+)__|\*([^*\n]+)\*|(?:^|(?<=\s))_([^_\n]+)_(?!\w)/g;
  let offset = 0;
  for (const match of text.matchAll(emphasis)) {
    parent.append(text.slice(offset, match.index));
    const el = document.createElement(match[1] || match[2] ? "strong" : "em");
    el.textContent = match[1] || match[2] || match[3] || match[4];
    parent.append(el);
    offset = match.index + match[0].length;
  }
  // A chunk may end in the middle of emphasis. Keep the text, not the delimiters.
  parent.append(
    text.slice(offset).replace(/(^|\s)[*_]{1,2}(?=\S|$)|[*_]{1,2}$/g, "$1"),
  );
}

export function formatReply(bubble, text) {
  const blocks = [];
  let block;
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) {
      block = null;
      continue;
    }
    const item = /^\s*(?:(\d{1,3})[.)]|[-*•+])\s+(.+)/.exec(line);
    const tag = item ? (item[1] ? "ol" : "ul") : "p";
    if (block?.localName !== tag) {
      block = document.createElement(tag);
      if (tag === "ol") block.start = Number(item[1]);
      blocks.push(block);
    }
    if (item) {
      const li = document.createElement("li");
      inline(li, item[2]);
      block.append(li);
    } else {
      if (block.childNodes.length) block.append(document.createElement("br"));
      inline(block, line);
    }
  }
  // Preserve completed blocks, selection and scroll position during streaming.
  blocks.forEach((node, i) => {
    const current = bubble.children[i];
    if (!current) bubble.append(node);
    else if (!current.isEqualNode(node)) current.replaceWith(node);
  });
  while (bubble.children.length > blocks.length)
    bubble.lastElementChild.remove();
}
