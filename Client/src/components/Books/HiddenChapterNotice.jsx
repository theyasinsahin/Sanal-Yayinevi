import React from 'react';
import { chapterLengthLabel } from '../../utils/chapterVisibility';
import './HiddenChapterNotice.css';

export default function HiddenChapterNotice({ chapter }) {
  return <section className="hidden-chapter-notice" aria-label="Gizli bölüm">
    <h3>Bu bölüm okuyuculara kapalı</h3>
    <p>{chapterLengthLabel(chapter)}</p>
    <p>Yazar bu bölümün içeriğini gizledi. Yeniden erişime açıldığında okuyabilirsiniz.</p>
  </section>;
}
