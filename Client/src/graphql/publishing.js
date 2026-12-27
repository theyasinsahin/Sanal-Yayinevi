import { gql } from '@apollo/client';

// "Basılmasını istiyorum", requests to partner publishers and their offers. Prices are in kuruş, VAT included.
export const PRINT_INTEREST = gql`
  query BookPrintInterest($bookId: ID!) { getBookById(id: $bookId) { id printInterest { count mine } } }
`;
export const SET_PRINT_INTEREST = gql`
  mutation SetPrintInterest($bookId: ID!, $interested: Boolean!) { setPrintInterest(bookId: $bookId, interested: $interested) { id printInterest { count mine } } }
`;

export const DEAL_TEMPLATE_FIELDS = gql`
  fragment DealTemplateFields on DealTemplate { id type typeLabel title summary royaltyPercent authorCostPercent }
`;
export const PARTNER_FIELDS = gql`
  ${DEAL_TEMPLATE_FIELDS}
  fragment PartnerFields on PartnerPublisher {
    id name shortName logoUrl intro interestThreshold responseDays
    genres { id name }
    dealTemplates { ...DealTemplateFields }
  }
`;
export const PRINT_ESTIMATE_FIELDS = gql`
  ${DEAL_TEMPLATE_FIELDS}
  fragment PrintEstimateFields on PrintEstimate {
    priceTableVersion priceTableDate validUntil unitMinor totalMinor
    deals { authorCostMinor template { ...DealTemplateFields } }
  }
`;
const DOSSIER_FIELDS = gql`
  fragment DossierFields on OfferDossier {
    title authorName summary genres wordCount chapterCount readerCount completionRate interestCount takenAt
    sampleChapters { title text }
  }
`;
const SIGNED_DEAL_FIELDS = gql`
  fragment SignedDealFields on SignedDeal { type firstPrintMinor state reportedAt answeredAt }
`;

export const PRINT_CHOICES = gql`
  query PrintChoices {
    printChoices { pagesMin pagesMax sizes { code label } papers { code label } covers { code label } innerColors { code label } }
  }
`;
export const AUTHOR_PUBLISHING = gql`
  ${PARTNER_FIELDS}
  query AuthorPublishing($bookId: ID!) {
    authorPublishing(bookId: $bookId) {
      interestCount wordCount blockers sampleLimit
      suggestedPages { size pages }
      chapters { id title }
      consent { version title body }
      publishers {
        ...PartnerFields thresholdReached openRequestId pricesValidUntil pricesExpired
        options { size pagesMin pagesMax paper cover innerColor quantities }
      }
    }
  }
`;
export const ESTIMATE_PRINT = gql`
  ${PRINT_ESTIMATE_FIELDS}
  query EstimatePrint($bookId: ID!, $publisherId: ID!, $specs: PrintSpecsInput!) {
    estimatePrint(bookId: $bookId, publisherId: $publisherId, specs: $specs) { ...PrintEstimateFields }
  }
`;
export const SEND_OFFER_REQUEST = gql`
  mutation SendOfferRequest($input: OfferRequestInput!) { sendOfferRequest(input: $input) { id status open } }
`;
export const MY_OFFER_REQUESTS = gql`
  query MyOfferRequests($bookId: ID, $page: Int) {
    myOfferRequests(bookId: $bookId, page: $page) {
      total page totalPages
      items { id status open createdAt respondBy bookId bookTitle publisher { id name } }
    }
  }
`;
export const MY_OFFER_REQUEST = gql`
  ${PRINT_ESTIMATE_FIELDS}
  ${DOSSIER_FIELDS}
  ${SIGNED_DEAL_FIELDS}
  query MyOfferRequest($id: ID!) {
    myOfferRequest(id: $id) {
      id status open createdAt updatedAt respondBy bookId bookTitle consentAt
      publisher { id name }
      specs { size pages paper cover innerColor quantity }
      estimate { ...PrintEstimateFields }
      dossier { ...DossierFields }
      contact { email phone at }
      deal { ...SignedDealFields }
      statusHistory { status at by }
    }
  }
`;
export const CLOSE_OFFER_REQUEST = gql`
  mutation CloseOfferRequest($id: ID!) { closeOfferRequest(id: $id) }
`;

export const OFFER_MESSAGES = gql`
  query OfferMessages($parentType: OfferThreadType!, $parentId: ID!, $page: Int) {
    offerMessages(parentType: $parentType, parentId: $parentId, page: $page) { total page totalPages items { id side mine text createdAt } }
  }
`;
export const SEND_OFFER_MESSAGE = gql`
  mutation SendOfferMessage($parentType: OfferThreadType!, $parentId: ID!, $text: String!) {
    sendOfferMessage(parentType: $parentType, parentId: $parentId, text: $text) { id }
  }
`;
export const SHARE_OFFER_CONTACT = gql`
  mutation ShareOfferContact($parentType: OfferThreadType!, $parentId: ID!, $email: String, $phone: String) {
    shareOfferContact(parentType: $parentType, parentId: $parentId, email: $email, phone: $phone) { email phone at }
  }
`;
export const REPORT_DEAL_SIGNED = gql`
  mutation ReportDealSigned($parentType: OfferThreadType!, $parentId: ID!, $dealType: DealType!, $firstPrintMinor: Int) {
    reportDealSigned(parentType: $parentType, parentId: $parentId, dealType: $dealType, firstPrintMinor: $firstPrintMinor) { state }
  }
`;
export const CONFIRM_DEAL_SIGNED = gql`
  mutation ConfirmDealSigned($parentType: OfferThreadType!, $parentId: ID!, $confirmed: Boolean!) {
    confirmDealSigned(parentType: $parentType, parentId: $parentId, confirmed: $confirmed) { state }
  }
`;

// ── Offers a publisher sends ────────────────────────────────────────

export const MY_PUBLISHER_OFFERS = gql`
  query MyPublisherOffers($bookId: ID, $page: Int) {
    myPublisherOffers(bookId: $bookId, page: $page) {
      total page totalPages
      items { id status open dealType validUntil createdAt bookId bookTitle publisher { id name } }
    }
  }
`;
export const OPEN_PUBLISHER_OFFER = gql`
  ${PARTNER_FIELDS}
  ${SIGNED_DEAL_FIELDS}
  mutation OpenPublisherOffer($id: ID!) {
    openPublisherOffer(id: $id) {
      id status open dealType validUntil createdAt bookId bookTitle
      publisher { ...PartnerFields }
      terms { royaltyPercent advance printRun rightsYears ebookRights notes }
      contact { email phone at }
      deal { ...SignedDealFields }
      statusHistory { status at by }
    }
  }
`;
export const RESPOND_TO_OFFER = gql`
  mutation RespondToOffer($id: ID!, $accept: Boolean!, $message: String, $email: String, $phone: String) {
    respondToOffer(id: $id, accept: $accept, message: $message, email: $email, phone: $phone) { id status open }
  }
`;
export const CLOSE_OFFER_TALK = gql`
  mutation CloseOfferTalk($id: ID!) { closeOfferTalk(id: $id) }
`;
export const BLOCK_PUBLISHER = gql`
  mutation BlockPublisher($publisherId: ID!, $blocked: Boolean!) { blockPublisher(publisherId: $publisherId, blocked: $blocked) }
`;
export const PUBLISHING_SETTINGS = gql`
  query PublishingSettings { appFeatures { publisherOffers } me { id authorSettings { publishingVisible } notificationSettings { publishingOffer offerUpdate emailOffers } } blockedPublishers { id name } }
`;
export const SAVE_PUBLISHING_VISIBLE = gql`
  mutation SavePublishingVisible($visible: Boolean!) { updateAuthorSettings(authorSettings: { publishingVisible: $visible }) { id authorSettings { publishingVisible } } }
`;

export const SAVE_OFFER_NOTICES = gql`
  mutation SaveOfferNotices($settings: NotificationSettingsInput!) { updateNotificationSettings(notificationSettings: $settings) { id notificationSettings { publishingOffer offerUpdate emailOffers } } }
`;

// ── The publisher portal ────────────────────────────────────────────

export const MANAGED_PUBLISHER_FIELDS = gql`
  ${DEAL_TEMPLATE_FIELDS}
  fragment ManagedPublisherFields on ManagedPublisher {
    id name shortName logoUrl intro interestThreshold responseDays isPartner isActive setupNeeded
    genres { id name }
    members { username fullName }
    dealTemplates { ...DealTemplateFields }
  }
`;
export const PRICE_TABLE_FIELDS = gql`
  fragment PriceTableFields on PriceTable { version updatedAt validUntil expired rows { size pagesMin pagesMax paper cover innerColor tiers { quantity unitMinor totalMinor } } }
`;
export const PORTAL_FEATURES = gql`
  query PublisherPortalFeatures { appFeatures { publisherOffers } }
`;
export const MY_PUBLISHER = gql`
  ${MANAGED_PUBLISHER_FIELDS}
  ${PRICE_TABLE_FIELDS}
  query MyPublisher { myPublisher { ...ManagedPublisherFields priceTable { ...PriceTableFields } } }
`;
export const PUBLISHER_REQUESTS = gql`
  query PublisherRequests($status: OfferRequestStatus, $page: Int) {
    publisherRequests(status: $status, page: $page) { total page totalPages items { id status open createdAt respondBy bookTitle } }
  }
`;
export const OPEN_PUBLISHER_REQUEST = gql`
  ${PRINT_ESTIMATE_FIELDS}
  ${DOSSIER_FIELDS}
  ${SIGNED_DEAL_FIELDS}
  mutation OpenPublisherRequest($id: ID!) {
    openPublisherRequest(id: $id) {
      id status open createdAt respondBy bookTitle
      specs { size pages paper cover innerColor quantity }
      estimate { ...PrintEstimateFields }
      dossier { ...DossierFields }
      contact { email phone at }
      deal { ...SignedDealFields }
      statusHistory { status at by }
    }
  }
`;
export const DECLINE_OFFER_REQUEST = gql`
  mutation DeclineOfferRequest($id: ID!, $message: String) { declineOfferRequest(id: $id, message: $message) { id status open } }
`;
export const SAVE_PRICE_TABLE = gql`
  mutation SavePriceTable($publisherId: ID, $baseVersion: Int!, $validUntil: DateTime!, $rows: [PriceRowInput!]!, $reason: String) {
    savePriceTable(publisherId: $publisherId, baseVersion: $baseVersion, validUntil: $validUntil, rows: $rows, reason: $reason) { version }
  }
`;
export const SAVE_DEAL_TEMPLATES = gql`
  ${DEAL_TEMPLATE_FIELDS}
  mutation SaveDealTemplates($publisherId: ID, $templates: [DealTemplateInput!]!, $reason: String) {
    saveDealTemplates(publisherId: $publisherId, templates: $templates, reason: $reason) { ...DealTemplateFields }
  }
`;
export const PUBLISHER_DISCOVERY = gql`
  query PublisherDiscovery($genreId: ID, $sort: DiscoverySort, $search: String, $page: Int) {
    publisherDiscovery(genreId: $genreId, sort: $sort, search: $search, page: $page) {
      total page totalPages
      items { id title urlSlug imageUrl summary authorName genres publishedAt interestCount readerCount completionRate refreshedAt hasManuscriptReview openOfferId acceptsOffers }
    }
  }
`;
export const SEND_PUBLISHER_OFFER = gql`
  mutation SendPublisherOffer($bookId: ID!, $dealType: DealType!, $terms: OfferTermsInput!, $validDays: Int!) {
    sendPublisherOffer(bookId: $bookId, dealType: $dealType, terms: $terms, validDays: $validDays) { id status }
  }
`;
export const SENT_PUBLISHER_OFFERS = gql`
  query SentPublisherOffers($status: PublisherOfferStatus, $page: Int) {
    sentPublisherOffers(status: $status, page: $page) { total page totalPages items { id status open dealType validUntil createdAt bookTitle } }
  }
`;
export const SENT_PUBLISHER_OFFER = gql`
  ${SIGNED_DEAL_FIELDS}
  query SentPublisherOffer($id: ID!) {
    sentPublisherOffer(id: $id) {
      id status open dealType validUntil createdAt bookTitle
      terms { royaltyPercent advance printRun rightsYears ebookRights notes }
      contact { email phone at }
      deal { ...SignedDealFields }
      statusHistory { status at by }
    }
  }
`;
export const WITHDRAW_OFFER = gql`
  mutation WithdrawOffer($id: ID!) { withdrawOffer(id: $id) { id status open } }
`;

// ── Administrators ──────────────────────────────────────────────────

export const ADMIN_PUBLISHERS = gql`
  ${MANAGED_PUBLISHER_FIELDS}
  query AdminPublishers($page: Int) {
    adminPublishers(page: $page) {
      total page totalPages
      items { ...ManagedPublisherFields priceTable { version updatedAt expired } contractVersion successFeeRule { kind amountMinor percent chargeAuthorFunded } }
    }
  }
`;
export const ADMIN_PRICE_TABLE = gql`
  ${PRICE_TABLE_FIELDS}
  query AdminPriceTable($publisherId: ID!) { adminPriceTable(publisherId: $publisherId) { ...PriceTableFields } }
`;
export const SAVE_PUBLISHER = gql`
  mutation SavePublisher($id: ID, $input: PublisherInput!, $reason: String!) { savePublisher(id: $id, input: $input, reason: $reason) { id name } }
`;
export const ADMIN_OFFER_REQUESTS = gql`
  query AdminOfferRequests($status: OfferRequestStatus, $page: Int) {
    adminOfferRequests(status: $status, page: $page) { total page totalPages items { id status createdAt updatedAt bookTitle publisherName authorUsername } }
  }
`;
export const ADMIN_PUBLISHER_OFFERS = gql`
  query AdminPublisherOffers($status: PublisherOfferStatus, $page: Int) {
    adminPublisherOffers(status: $status, page: $page) { total page totalPages items { id status dealType validUntil createdAt updatedAt bookTitle publisherName authorUsername } }
  }
`;
export const SUCCESS_FEES = gql`
  query SuccessFees($status: SuccessFeeStatus, $page: Int) {
    successFees(status: $status, page: $page) {
      total page totalPages
      items { id publisherName dealType sourceType reportedAt confirmedAt amountMinor status note }
      totals { status count amountMinor }
      waitingForRule { id sourceType publisherName dealType confirmedAt }
    }
  }
`;
export const UPDATE_SUCCESS_FEE = gql`
  mutation UpdateSuccessFee($id: ID!, $status: SuccessFeeStatus!, $note: String, $reason: String!) {
    updateSuccessFee(id: $id, status: $status, note: $note, reason: $reason) { id status note }
  }
`;
