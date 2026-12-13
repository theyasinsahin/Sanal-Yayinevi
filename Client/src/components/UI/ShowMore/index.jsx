import React from 'react';
import './ShowMore.css';

export const SHOW_MORE_STEP = 5;

/** "Devamını gör" under a long list: reveals the next batch each time it is pressed. */
const ShowMore = ({ remaining, onClick, label = 'Devamını gör' }) => {
  if (!(remaining > 0)) return null;
  const next = Math.min(SHOW_MORE_STEP, remaining);
  return <div className="show-more">
    <button type="button" className="show-more__button" onClick={onClick}>
      {label}<span className="show-more__count"> (+{next})</span>
    </button>
  </div>;
};

export default ShowMore;
