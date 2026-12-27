import Genre from '../../models/genre.js';
import { DEAL_TYPES } from '../../config/publishing.js';
import * as organisations from '../../services/publisherOrgService.js';
import * as estimates from '../../services/printEstimateService.js';
import * as requests from '../../services/offerRequestService.js';
import * as threads from '../../services/offerThreadService.js';

const genres = ({ genreIds }) => genreIds.length ? Genre.find({ _id: { $in: genreIds } }).select('name').sort({ name: 1 }) : [];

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
    adminPublishers: (_, args, context) => organisations.adminPublishers(context, args),
    adminOfferRequests: (_, args, context) => requests.adminOfferRequests(context, args),
  },
  Mutation: {
    savePublisher: (_, args, context) => organisations.savePublisher(context, args),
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
