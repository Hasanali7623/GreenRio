import { useState } from 'react';
export function usePaged(rows, size = 10) {
  const [page, setPage] = useState(1);
  const safePage = Math.min(page, Math.max(1, Math.ceil(rows.length / size)));
  return { page: safePage, setPage, rows: rows.slice((safePage - 1) * size, safePage * size), total: rows.length, pageSize: size };
}
