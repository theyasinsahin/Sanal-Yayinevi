import * as moderation from '../../services/moderationService.js';

const described = async record => moderation.describeCase(await record);

export default {
  Query: {
    moderationQueue: (_, args, context) => moderation.moderationQueue(context, args),
    myModerationCases: (_, args, context) => moderation.myModerationCases(context, args),
  },
  Mutation: {
    reportContent: (_, args, context) => moderation.reportContent(context, args),
    appealModeration: (_, args, context) => described(moderation.appealModeration(context, args)),
    resolveModerationCase: (_, args, context) => described(moderation.resolveModerationCase(context, args)),
    resolveModerationAppeal: (_, args, context) => described(moderation.resolveModerationAppeal(context, args)),
  },
  MyModerationCase: {
    appealText: record => record.appeal?.text || null,
    appealAccepted: record => record.appeal?.accepted ?? null,
    appealNote: record => record.appeal?.note || null,
  },
};
