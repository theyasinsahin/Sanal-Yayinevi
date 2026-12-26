import { gql } from '@apollo/client';

export const BOOK_READER_INSIGHTS = gql`
  fragment ReaderSummaryFields on ReaderCommentSummary {
    themes praise criticism confusionPoints { paragraphIndex note } sentiment { positive mixed negative }
    representativeQuotes commentCount readCount generatedAt
  }
  query BookReaderInsights($bookId: ID!) {
    bookReaderInsights(bookId: $bookId) {
      minReaders readers summariesEnabled generatedAt
      summary { ...ReaderSummaryFields }
      chapters {
        chapterId order title wordCount enoughData readers estimatedReaders completedReaders lossRate
        averageSeconds medianSeconds secondsPerWord skimmed
        activity { paragraphCount commentCount quoteCount unplacedCount paragraphs { paragraphIndex excerpt comments quotes } }
        summary { ...ReaderSummaryFields }
      }
    }
  }
`;
