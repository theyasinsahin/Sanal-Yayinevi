// src/graphql/resolvers/paragraphComment.js
import * as ParagraphCommentService from '../../services/paragraphCommentService.js';
import { underReview } from '../../utils/moderationVisibility.js';
import User from '../../models/user.js';

export default {
  Query: {
    getParagraphComments: (_, { chapterId, paragraphIndex }, { user }) =>
      ParagraphCommentService.getParagraphComments(chapterId, paragraphIndex, user),
    getParagraphCommentCounts: (_, { chapterId }, { user }) =>
      ParagraphCommentService.getParagraphCommentCounts(chapterId, user),
    myCommentedChapters: (_, { bookId }, { user }) =>
      ParagraphCommentService.getMyCommentedChapters(bookId, user),
  },

  Mutation: {
    addParagraphComment: async (_, args, { user }) => {
      if (!user) throw new Error('Giriş yapmalısınız.');
      return ParagraphCommentService.addParagraphComment(user._id, args);
    },
    deleteParagraphComment: async (_, { id }, { user }) => {
      if (!user) throw new Error('Giriş yapmalısınız.');
      return ParagraphCommentService.deleteParagraphComment(id, user._id);
    },
    toggleParagraphCommentLike: async (_, { id }, { user }) => {
      if (!user) throw new Error('Giriş yapmalısınız.');
      return ParagraphCommentService.toggleParagraphCommentLike(id, user._id);
    },
  },

  ParagraphComment: {
    user: (parent) => parent.userId,
    underReview,
    visibleTo: async (parent, _, { user }) => {
      const author = String(parent.userId?._id ?? parent.userId);
      if (!user || String(user._id) !== author || !parent.visibleTo?.length) return [];
      const people = await User.find({ _id: { $in: parent.visibleTo }, isDeleted: false }).select('username fullName profilePicture').lean();
      return people.map(person => ({ id: String(person._id), username: person.username, fullName: person.fullName || '', profilePicture: person.profilePicture || '' }));
    },
  },
};