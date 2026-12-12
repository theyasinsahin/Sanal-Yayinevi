import CompactNumber from '../../UI/CompactNumber';
// src/components/ParagraphComment/ParagraphRenderer/index.jsx
import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import { useQuery } from '@apollo/client';
import { ChatBubbleOutline, Bookmark, BookmarkBorder } from '@mui/icons-material';
import { GET_PARAGRAPH_COMMENT_COUNTS } from '../../../graphql/queries/paragraphComment';
import ParagraphCommentPanel from '../ParagraphCommentPanel';
import './ParagraphRenderer.css';
import { cleanRichText } from '../../../utils/richText';

const ParagraphRenderer = ({ 
  content, 
  bookId, 
  chapterId,
  requestedParagraphIndex,
  restoreParagraphIndex,
  bookmark,        // { paragraphIndex } — mevcut ayraç
  jumpTo,          // { paragraphIndex, at } — "Ayraca git" isteği
  onCommentAdded,  // () => void — okuyucunun yorum yaptığı bölümleri yenilemek için
  onSetBookmark,   // (paragraphIndex) => void
  onRemoveBookmark // () => void
}) => {
  const [openPanelIndex, setOpenPanelIndex] = useState(null);
  const blockRefs = useRef({});
  const restored = useRef('');
  useEffect(() => {
    if (Number.isInteger(requestedParagraphIndex) && requestedParagraphIndex >= 0) setOpenPanelIndex(requestedParagraphIndex);
  }, [chapterId, requestedParagraphIndex]);

  const { data: countsData, refetch: refetchCounts } = useQuery(
    GET_PARAGRAPH_COMMENT_COUNTS,
    { variables: { chapterId }, skip: !chapterId }
  );

  const countsMap = useMemo(() => {
    const map = {};
    (countsData?.getParagraphCommentCounts || []).forEach(({ paragraphIndex, count }) => {
      map[paragraphIndex] = count;
    });
    return map;
  }, [countsData]);

  const segments = useMemo(() => {
    if (!content) return [];
    const parser = new DOMParser();
    const doc = parser.parseFromString(cleanRichText(content), 'text/html');
    const nodes = Array.from(doc.body.childNodes);
    let paragraphIndex = 0;
    return nodes.map((node) => {
      if (node.nodeName === 'P') {
        const html = node.outerHTML;
        const idx = paragraphIndex++;
        return { type: 'paragraph', html, index: idx };
      }
      const div = document.createElement('div');
      div.appendChild(node.cloneNode(true));
      return { type: 'other', html: div.innerHTML };
    });
  }, [content]);

  const handleToggle = (index) => {
    setOpenPanelIndex(prev => prev === index ? null : index);
  };

  const handleKeyDown = useCallback((e, index) => {
    if (e.key === ' ' || e.key === 'Enter') {
      if (openPanelIndex !== index) {
        e.preventDefault();
        const el = blockRefs.current[index];
        if (el) {
          const twoLines = parseFloat(getComputedStyle(el).lineHeight || '28') * 2;
          window.scrollBy({ top: twoLines, behavior: 'smooth' });
        }
      }
    }
  }, [openPanelIndex]);

  useEffect(() => {
    if (!Number.isInteger(restoreParagraphIndex) || restoreParagraphIndex < 0) return undefined;
    const key = `${chapterId}:${restoreParagraphIndex}`;
    if (restored.current === key) return undefined;
    const paragraphs = segments.filter(segment => segment.type === 'paragraph');
    if (!paragraphs.length) return undefined;
    const index = Math.min(restoreParagraphIndex, paragraphs.length - 1);
    const frame = requestAnimationFrame(() => {
      const element = blockRefs.current[index];
      if (element) { element.scrollIntoView({ block: 'start', behavior: 'auto' }); restored.current = key; }
    });
    return () => cancelAnimationFrame(frame);
  }, [chapterId, restoreParagraphIndex, segments]);

  // "Ayraca git": bring the bookmarked paragraph to the middle of the screen and move focus to it.
  useEffect(() => {
    if (!jumpTo || !Number.isInteger(jumpTo.paragraphIndex) || !segments.length) return undefined;
    const frame = requestAnimationFrame(() => {
      const element = blockRefs.current[jumpTo.paragraphIndex];
      if (!element) return;
      element.scrollIntoView({ block: 'center', behavior: 'smooth' });
      element.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [jumpTo, segments]);

  return (
    <div className="paragraph-renderer" data-quote-source="">
      {segments.map((segment, i) => {
        if (segment.type === 'other') {
          return (
            <div key={i} dangerouslySetInnerHTML={{ __html: segment.html }} />
          );
        }

        const count = countsMap[segment.index] || 0;
        const isOpen = openPanelIndex === segment.index;
        const isBookmarked = bookmark?.paragraphIndex === segment.index;

        return (
          <div
            key={i}
            className={`paragraph-block${segment.index === 0 ? ' paragraph-block--first' : ''}${isBookmarked ? ' has-bookmark' : ''}`}
            ref={(el) => { blockRefs.current[segment.index] = el; }}
            tabIndex={0}
            onKeyDown={(e) => handleKeyDown(e, segment.index)}
            aria-label={isBookmarked ? `Ayraç: ${segment.index + 1}. paragraf, kaldığın yer` : undefined}
          >
            {/* Ayraç göstergesi: işaretli paragrafın hemen üstünde, paragrafın kendisi de vurgulanır. */}
            {isBookmarked && (
              <div className="paragraph-bookmark-indicator">
                <Bookmark fontSize="inherit" aria-hidden="true" />
                <span>Ayraç · Burada kaldın</span>
              </div>
            )}

            {/* Paragraf içeriği */}
            <div
              className="paragraph-content"
              dangerouslySetInnerHTML={{ __html: segment.html }}
            />

            {/* Ayraç ve yorum işlemleri metin seçiminden ayrı tutulur. */}
            <div
              className="paragraph-action-row"
              onTouchEnd={(e) => e.stopPropagation()}
            >
              {/* Ayraç butonu */}
              {onSetBookmark && (
                <button
                  type="button"
                  className={`paragraph-bookmark-btn ${isBookmarked ? 'active' : ''}`}
                  onClick={() => isBookmarked ? onRemoveBookmark?.() : onSetBookmark(segment.index)}
                  aria-label={isBookmarked ? 'Bu paragraftaki ayracı kaldır' : 'Ayracı bu paragrafa koy'}
                  title={isBookmarked ? 'Bu paragraftaki ayracı kaldır' : 'Ayracı bu paragrafa koy (yukarıdaki paragraf)'}
                >
                  {isBookmarked 
                    ? <Bookmark fontSize="inherit" aria-hidden="true" /> 
                    : <BookmarkBorder fontSize="inherit" aria-hidden="true" />
                  }
                  <span className="paragraph-bookmark-label">{isBookmarked ? 'Ayracı kaldır' : 'Ayraç koy'}</span>
                </button>
              )}

              {/* Yorum butonu */}
              <button
                className={`paragraph-comment-trigger ${isOpen ? 'active' : ''} ${count > 0 ? 'has-comments' : ''}`}
                onClick={() => handleToggle(segment.index)}
                title={`${count} yorum`}
              >
                <ChatBubbleOutline fontSize="inherit" />
                {count > 0 && (
                  <CompactNumber className="paragraph-comment-count" value={count} label="yorum" />
                )}
              </button>
            </div>

            {isOpen && (
              <ParagraphCommentPanel
                bookId={bookId}
                chapterId={chapterId}
                paragraphIndex={segment.index}
                onClose={() => setOpenPanelIndex(null)}
                onCommentAdded={() => { refetchCounts(); onCommentAdded?.(); }}
              />
            )}
          </div>
        );
      })}
    </div>
  );
};

export default ParagraphRenderer;
