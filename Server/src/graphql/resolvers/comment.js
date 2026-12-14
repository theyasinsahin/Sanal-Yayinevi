import * as CommentService from '../../services/commentService.js';
import * as UserService from '../../services/userService.js';
import { authenticateUser } from '../../utils/auth.js';
import { getLoaders } from '../loaders.js';

export default {
  Query: {
    getCommentsByBookId: async (_, { bookId }) => {
      return CommentService.findCommentsByBookId(bookId);
    },

    getCommentById: async (_, { id }) => {
      const comment = await CommentService.findCommentById(id);
      if (!comment) throw new Error("Yorum bulunamadı.");
      return comment;
    },

    getCommentsByUserId: async (_, { userId }) => {
      return CommentService.findCommentsByUserId(userId);
    },

    getAllComments: async (_, args) => {
      return CommentService.findAllComments(args);
    }
  },

  Mutation: {
      createComment: async (_, { bookId, content, isSpoiler }, { user }) => {
          if(!user) throw new Error("Giriş yapmalısınız");
          
          // Kitap referansını güncelleme işini Service içindeki createComment'e ekleyebilirsin
          // veya burada basitçe bırakabilirsin. Service'i güncellemeni öneririm.
          return CommentService.createComment({
              userId: user._id,
              bookId,
              content,
              isSpoiler: isSpoiler === true,
              date: new Date().toISOString()
          });
      },

      replyToComment: async (_, { bookId, content, parentCommentId }, { user }) => {
          if(!user) throw new Error("Giriş yapmalısınız");

          return CommentService.createReply(user, bookId, content, parentCommentId);
      },

      deleteComment: async (_, { id }, { user }) => {
          if(!user) throw new Error("Giriş yapmalısınız");

          const comment = await CommentService.findCommentById(id);
          
          // Yetki: Yorum sahibi mi?
          if (comment.userId.toString() !== user._id.toString()) {
              throw new Error("Yetkiniz yok.");
          }

          return CommentService.deleteCommentRecursive(id);
      },

      toggleCommentLike: async (_, { commentId }, { user }) => {
          if(!user) throw new Error("Giriş yapmalısınız");
          
          return CommentService.toggleLike(commentId, user._id);
      }
  },

  // FIELD RESOLVERS (İlişkileri Çözme)
  Comment: {
    isSpoiler: parent => parent.isSpoiler === true,
    // comment.userId (User Objesi) istendiğinde çalışır
    userId: async (parent, _, context) => {
      // parent.userId veritabanındaki ID'dir.
      // Bunu kullanarak User objesini bulup dönüyoruz.
      const id = parent.userId?._id || parent.userId;
      return id ? getLoaders(context).users.load(id) : null;
    },

    // comment.replies istendiğinde çalışır
    replies: async (parent) => {
        // Eğer yorumun içinde reply ID'leri varsa onları populate ederiz
        // Veya parentId mantığı varsa servisten çağırırız.
        // Şimdilik boş dizi veya servisteki logic:
        if (parent.replies && parent.replies.length > 0) {
             // Bu logic, replies array'inde ID'ler tutulduğunu varsayar
             // Service'e findCommentsByIds gibi bir metod ekleyip kullanabilirsin
             // Şimdilik null veya boş dönelim, yapıya göre güncellersin.
             return []; 
        }
        return [];
    }
  },
};
