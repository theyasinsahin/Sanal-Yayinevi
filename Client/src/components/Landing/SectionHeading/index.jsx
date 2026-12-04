import React from 'react';
import './SectionHeading.css';

/**
 * Bölüm başlığı: "01 / Seçki" etiketi, daktilo başlık, açıklama
 * ve sağda isteğe bağlı bağlantı.
 */
const SectionHeading = ({ number, eyebrow, title, titleId, description, descriptionProps = {}, action, className = '' }) => (
  <header className={`section-heading ${className}`.trim()}>
    <div className="section-heading__text">
      {(number || eyebrow) && (
        <p className="section-heading__eyebrow">
          {number && <span className="section-heading__number">{number}</span>}
          {eyebrow}
        </p>
      )}
      <h2 id={titleId} className="section-heading__title">{title}</h2>
      {description && <p className="section-heading__description" {...descriptionProps}>{description}</p>}
    </div>
    {action && <div className="section-heading__action">{action}</div>}
  </header>
);

export default SectionHeading;
