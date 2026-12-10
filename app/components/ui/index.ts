/**
 * Canonical shared UI primitive barrel (references/component-guidelines.md).
 * Import shared controls from `@components/ui` rather than duplicating markup.
 */
export { Button, IconButton, buttonVariants, type ButtonProps, type IconButtonProps } from './button';
export { Badge, badgeVariants, type BadgeProps } from './badge';
export {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
  cardVariants,
  type CardProps,
} from './card';
export { Dialog, type DialogProps } from './dialog';
export {
  TextField,
  TextAreaField,
  SelectField,
  type TextFieldProps,
  type TextAreaFieldProps,
  type SelectFieldProps,
} from './form-field';
export { Snackbar, type SnackbarProps, type SnackbarSeverity } from './snackbar';
export { EmptyState, ErrorState, type EmptyStateProps, type ErrorStateProps } from './empty-state';
export { ChatMessage, type ChatMessageProps, type ChatMessageRole } from './chat-message';
