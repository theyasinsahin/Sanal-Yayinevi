import React from 'react';
import { Button } from './Button';
import './Pager.css';

/** Previous and next buttons for lists that only know the size of the page in hand. */
export default function Pager({ page, setPage, count, size = 20 }) {
  return <div className="ui-pager">
    <Button variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>Önceki</Button>
    <span>Sayfa {page}</span>
    <Button variant="outline" disabled={count < size} onClick={() => setPage(page + 1)}>Sonraki</Button>
  </div>;
}
