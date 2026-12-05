// Starts a browser download. The BOM makes Excel read the file as UTF-8.
export function downloadFile(filename, text, mime = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob(['\uFEFF', text], { type: mime }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const datedName = (base) => `${base}-${new Date().toISOString().slice(0, 10)}.csv`;
