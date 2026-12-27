import Genre from '../../models/genre.js';
import { DEAL_TYPES } from '../../config/publishing.js';
import * as organisations from '../../services/publisherOrgService.js';
import * as estimates from '../../services/printEstimateService.js';
import * as requests from '../../services/offerRequestService.js';
import * as discovery from '../../services/publisherDiscoveryService.js';
import * as offers from '../../services/publisherOfferService.js';
import * as fees from '../../services/successFeeService.js';
import * as threads from '../../services/offerThreadService.js';

const genres = ({ genreIds }) => genreIds.length ? Genre.find({ _id: { $in: genreIds } }).select('name').sort({ name: 1 }).exec() : [];

export default {
  PartnerPublisher: { genres },
  ManagedPublisher: { genres },
  DealTemplate: { typeLabel: ({ type }) => DEAL_TYPES[type].label },
  Query: {
    printChoices: () => estimates.printChoices(),
    authorPublishing: (_, args, context) => estimates.authorPublishing(context, args),
    estimatePrint: (_, args, context) => estimates.estimatePrint(context, args),
    myOfferRequests: (_, args, context) => requests.myOfferRequests(context, args),
    myOfferRequest: (_, args, context) => requests.myOfferRequest(context, args),
    offerMessages: (_, args, context) => threads.offerMessages(context, args),
    myPublisher: (_, __, context) => organisations.myPublisher(context),
    publisherRequests: (_, args, context) => requests.publisherRequests(context, args),
    publisherDiscovery: (_, args, context) => discovery.publisherDiscovery(context, args),
    sentPublisherOffers: (_, args, context) => offers.sentPublisherOffers(context, args),
    sentPublisherOffer: (_, args, context) => offers.sentPublisherOffer(context, args),
    myPublisherOffers: (_, args, context) => offers.myPublisherOffers(context, args),
    blockedPublishers: (_, __, context) => offers.blockedPublishers(context),
    adminPublisherOffers: (_, args, context) => offers.adminPublisherOffers(context, args),
    successFees: (_, args, context) => fees.successFees(context, args),
    adminPriceTable: (_, args, context) => organisations.adminPriceTable(context, args),
    adminPublishers: (_, args, context) => organisations.adminPublishers(context, args),
    adminOfferRequests: (_, args, context) => requests.adminOfferRequests(context, args),
  },
  Mutation: {
    async savePublisher(_, args, context) {
      const saved = await organisations.savePublisher(context, args);
      if (args.input.successFeeRule) await fees.recordMissingFees();
      return saved;
    },
    sendPublisherOffer: (_, args, context) => offers.sendPublisherOffer(context, args),
    openPublisherOffer: (_, args, context) => offers.openPublisherOffer(context, args),
    respondToOffer: (_, args, context) => offers.respondToOffer(context, args),
    withdrawOffer: (_, args, context) => offers.withdrawOffer(context, args),
    closeOfferTalk: (_, args, context) => offers.closeOfferTalk(context, args),
    blockPublisher: (_, args, context) => offers.blockPublisher(context, args),
    reportDealSigned: (_, args, context) => fees.reportDealSigned(context, args),
    confirmDealSigned: (_, args, context) => fees.confirmDealSigned(context, args),
    updateSuccessFee: (_, args, context) => fees.updateSuccessFee(context, args),
    savePriceTable: (_, args, context) => organisations.savePriceTable(context, args),
    saveDealTemplates: (_, args, context) => organisations.saveDealTemplates(context, args),
    sendOfferRequest: (_, { input }, context) => requests.sendOfferRequest(context, input),
    openPublisherRequest: (_, args, context) => requests.publisherRequest(context, args),
    declineOfferRequest: (_, args, context) => requests.declineOfferRequest(context, args),
    shareOfferContact: (_, args, context) => threads.shareOfferContact(context, args),
    closeOfferRequest: (_, args, context) => requests.closeOfferRequest(context, args),
    sendOfferMessage: (_, args, context) => threads.sendOfferMessage(context, args),
  },
};
