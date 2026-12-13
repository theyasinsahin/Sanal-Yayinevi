import CompactNumber from '../../UI/CompactNumber';
// src/components/ParagraphComment/ParagraphRenderer/index.jsx
import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import { useQuery } from '@apollo/client';
import { ChatBubbleOutline, Bookmark, BookmarkBorder } from '@mui/icons-material';
import { GET_PARAGRAPH_COMMENT_COUNTS } from '../../../graphql/queries/paragraphComment';
import { GET_SHARED_HIGHLIGHTS } from '../../../graphql/sharedHighlight';
import { useAuth } from '../../../context/AuthContext';
import { resolveAnchor, wrapTextRanges } from '../../../utils/highlightAnchor';
import FriendLineBubble from '../../SharedHighlight/FriendLineBubble';
import ParagraphCommentPanel from '../ParagraphCommentPanel';
import '../../SharedHighlight/SharedHighlight.css';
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
  const [bubble, setBubble] = useState(null);
  const rootRef = useRef(null);
  const bubbleTarget = useRef(null);
  const blockRefs = useRef({});
  const signedIn = Boolean(useAuth()?.user);
  const restored = useRef('');
  useEffect(() => {
    if (Number.isInteger(requestedParagraphIndex) && requestedParagraphIndex >= 0) setOpenPanelIndex(requestedParagraphIndex);
  }, [chapterId, requestedParagraphIndex]);

  const { data: countsData, refetch: refetchCounts } = useQuery(
    GET_PARAGRAPH_COMMENT_COUNTS,
    { variables: { chapterId }, skip: !chapterId }
  );

  // Lines friends underlined for this reader (and the reader's own). Guests have none.
  const { data: lineData } = useQuery(GET_SHARED_HIGHLIGHTS, { variables: { chapterId }, skip: !chapterId || !signedIn });
  const lines = useMemo(() => (signedIn ? lineData?.getSharedHighlights : null) || [], [signedIn, lineData]);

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
        return { type: 'paragraph', html, index: idx, text: node.textContent };
      }
      const div = document.createElement('div');
      div.appendChild(node.cloneNode(true));
      return { type: 'other', html: div.innerHTML };
    });
  }, [content]);

  // Where each stored line sits in the chapter as it is now. Lines whose text is gone are listed under their old paragraph.
  const placed = useMemo(() => {
    const texts = segments.filter(segment => segment.type === 'paragraph').map(segment => segment.text);
    const ranges = {}, changed = {};
    for (const line of lines) {
      const where = resolveAnchor(texts, line.anchor);
      if (where.status === 'changed') (changed[where.paragraphIndex] ||= []).push(line);
      else (ranges[where.paragraphIndex] ||= []).push({ start: where.start, end: where.end, ids: [line.id] });
    }
    return { ranges, changed };
  }, [segments, lines]);

  const openBubble = (items, target) => {
    const root = rootRef.current?.getBoundingClientRect(), box = target.getBoundingClientRect();
    const left = Math.max(0, Math.min(box.left - (root?.left || 0), (root?.width || 0) - 320));
    bubbleTarget.current = target;
    setBubble({ items, top: box.bottom - (root?.top || 0) + 6, left });
  };
  const closeBubble = useCallback(() => {
    setBubble(null);
    if (bubbleTarget.current?.isConnected) bubbleTarget.current.focus?.();
  }, []);
  const fromMark = event => {
    const mark = event.target.closest?.('mark[data-friend-line]');
    if (!mark) return;
    if (event.type === 'keydown') { if (event.key !== 'Enter' && event.key !== ' ') return; event.preventDefault(); event.stopPropagation(); }
    else if (!window.getSelection()?.isCollapsed) return;
    const ids = mark.dataset.friendLine.split(' ');
    openBubble(ids.map(id => lines.find(line => line.id === id)).filter(Boolean).map(line => ({ line, changed: false })), mark);
  };
  useEffect(() => { setBubble(null); }, [chapterId]);

  const handleToggle = (index) => {
    setOpenPanelIndex(prev => prev === index ? null : index);
  };

  const handleKeyDown = useCallback((e, index) => {
    if (e.target.closest?.('mark[data-friend-line]')) return;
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
    <div className="paragraph-renderer" data-quote-source="" ref={rootRef} onClick={fromMark} onKeyDown={fromMark}>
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
            {/* Ayraç paragrafın başında: okumadığın paragrafta kalırsın. Yorum ise sonda: okuduğun paragrafa yorum yaparsın. */}
            {(onSetBookmark || isBookmarked) && <div className="paragraph-bookmark-row" onTouchEnd={(e) => e.stopPropagation()}>
              {isBookmarked && (
                <div className="paragraph-bookmark-indicator">
                  <Bookmark fontSize="inherit" aria-hidden="true" />
                  <span>Ayraç · Burada kaldın</span>
                </div>
              )}
              {/* Ayraç butonu */}
              {onSetBookmark && (
                <button
                  type="button"
                  className={`paragraph-bookmark-btn ${isBookmarked ? 'active' : ''}`}
                  onClick={() => isBookmarked ? onRemoveBookmark?.() : onSetBookmark(segment.index)}
                  aria-label={isBookmarked ? 'Bu paragraftaki ayracı kaldır' : 'Ayracı bu paragrafa koy'}
                  title={isBookmarked ? 'Bu paragraftaki ayracı kaldır' : 'Ayracı bu paragrafa koy'}
                >
                  {isBookmarked 
                    ? <Bookmark fontSize="inherit" aria-hidden="true" /> 
                    : <BookmarkBorder fontSize="inherit" aria-hidden="true" />
                  }
                  <span className="paragraph-bookmark-label">{isBookmarked ? 'Ayracı kaldır' : 'Ayraç koy'}</span>
                </button>
              )}
            </div>}

            {/* Paragraf içeriği */}
            <div
              className="paragraph-content"
              data-paragraph-index={segment.index}
              dangerouslySetInnerHTML={{ __html: placed.ranges[segment.index] ? wrapTextRanges(segment.html, placed.ranges[segment.index]) : segment.html }}
            />
            {placed.changed[segment.index] && (
              <div className="friend-line-changed-row">
                {placed.changed[segment.index].map(line => (
                  <button key={line.id} type="button" className="friend-line-changed"
                    onClick={event => openBubble([{ line, changed: true }], event.currentTarget)}>
                    Çizilmiş bir satır değişti
                  </button>
                ))}
              </div>
            )}

            {/* Ayraç ve yorum işlemleri metin seçiminden ayrı tutulur. */}
            <div
              className="paragraph-action-row"
              onTouchEnd={(e) => e.stopPropagation()}
            >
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
      {bubble && <FriendLineBubble items={bubble.items} position={bubble} onClose={closeBubble} />}
    </div>
  );
};

export default ParagraphRenderer;
