'use strict';

const { z } = require('zod');

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(5, 'Adresse e-mail trop courte')
  .max(180, 'Adresse e-mail trop longue')
  .email('Adresse e-mail invalide');

const passwordSchema = z
  .string()
  .min(10, 'Le mot de passe doit contenir au moins 10 caractères')
  .max(128, 'Le mot de passe ne peut pas dépasser 128 caractères')
  .regex(/[a-z]/, 'Le mot de passe doit contenir au moins une minuscule')
  .regex(/[A-Z]/, 'Le mot de passe doit contenir au moins une majuscule')
  .regex(/[0-9]/, 'Le mot de passe doit contenir au moins un chiffre')
  .regex(/[^A-Za-z0-9]/, 'Le mot de passe doit contenir au moins un caractère spécial');

const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Le nom doit contenir au moins 2 caractères')
    .max(80, 'Le nom ne peut pas dépasser 80 caractères'),
  email: emailSchema,
  password: passwordSchema,
});

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Mot de passe requis').max(128),
});

const taskFields = {
  title: z
    .string()
    .trim()
    .min(1, 'Le titre est obligatoire')
    .max(120, 'Le titre ne peut pas dépasser 120 caractères'),
  description: z
    .string()
    .trim()
    .max(2000, 'La description ne peut pas dépasser 2000 caractères'),
  status: z.enum(['todo', 'in_progress', 'done']),
  priority: z.enum(['low', 'medium', 'high']),
  dueDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Format de date attendu : AAAA-MM-JJ')
    .nullable(),
};

const taskCreateSchema = z.object({
  title: taskFields.title,
  description: taskFields.description.optional().default(''),
  status: taskFields.status.optional().default('todo'),
  priority: taskFields.priority.optional().default('medium'),
  dueDate: taskFields.dueDate.optional().default(null),
});

const taskUpdateSchema = z
  .object({
    title: taskFields.title.optional(),
    description: taskFields.description.optional(),
    status: taskFields.status.optional(),
    priority: taskFields.priority.optional(),
    dueDate: taskFields.dueDate.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Au moins un champ doit être fourni',
  });

const userUpdateSchema = z
  .object({
    role: z.enum(['admin', 'user']).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => data.role !== undefined || data.isActive !== undefined, {
    message: 'Au moins un champ (role ou isActive) doit être fourni',
  });

module.exports = {
  emailSchema,
  passwordSchema,
  registerSchema,
  loginSchema,
  taskCreateSchema,
  taskUpdateSchema,
  userUpdateSchema,
};
