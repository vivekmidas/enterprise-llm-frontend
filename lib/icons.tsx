import React from 'react';
import type { ComponentType } from 'react';
import {
  Zap,
  Bot,
  Database,
  Mail,
  Globe,
  Shield,
  MessageSquare,
  Clock,
  Lock,
  AlertTriangle,
  LibraryBig,
  Settings,
  PhoneCall,
  Send,
  MessageCircle,
  PlayCircle,
  CheckCircle,
  XCircle,
  Shuffle,
  Play,
  Pause,
  Plus,
  Edit2,
  Trash2,
  Box,
  Tag,
  Code2,
  Users,
  Activity,
  Network,
  X,
  Save,
  List,
  Power,
  Search,
  Workflow,
  GitFork,
  ShieldAlert,
  History,
  Key,
  Bell,
  Brain,
  Blocks,
  RefreshCw,
  BookOpen,
  FlaskRound,
  Heart,
  Fence,
  Cloud,
  MicVocal,
  TrendingUp,
  FileText,
  FileUp,
  Folder,
  UserCog,
  UserCheck,
  Wrench,
  Stamp,
  Webhook,
  Plug,
  MailOpen,
  Variable,
} from 'lucide-react';
import { Tooltip } from '@/app/components/Tooltip';

export const IconMap: Record<string, any> = {
  'play-circle': PlayCircle,
  zap: Zap,
  lock: Lock,
  'mic-signal': MicVocal,
  'message-square': MessageSquare,
  database: Database,
  mail: Mail,
  globe: Globe,
  brain: Brain,
  workflow: Workflow,
  shuffle: Shuffle,
  bell: Bell,
  history: History,
  gitfork: GitFork,
  shield: ShieldAlert,
  clock: Clock,
  key: Key,
  'alert-triangle': AlertTriangle,
  settings: Settings,
  'phone-call': PhoneCall,
  send: Send,
  'message-circle': MessageCircle,
  'check-circle': CheckCircle,
  'x-circle': XCircle,
  bot: Bot,
  play: Play,
  pause: Pause,
  librarybig: LibraryBig,
  plus: Plus,
  Plus: Plus,
  edit: Edit2,
  edit2: Edit2,
  Edit2: Edit2,
  Save: Save,
  trash2: Trash2,
  Trash2: Trash2,
  blocks: Blocks,
  box: Box,
  tag: Tag,
  code2: Code2,
  users: Users,
  userstatus: Users,
  activity: Activity,
  network: Network,
  x: X,
  X: X,
  save: Save,
  fence: Fence,
  power: Power,
  refreshCw: RefreshCw,
  search: Search,
  list: List,
  List: List,
  heart: Heart,
  cloud: Cloud,
  bookOpen: BookOpen,
  'book-open': BookOpen,
  flaskRound: FlaskRound,
  'flask-round': FlaskRound,
  'trending-up': TrendingUp,
  'file-text': FileText,
  'file-up': FileUp,
  folder: Folder,
  'user-cog': UserCog,
  'user-check': UserCheck,
  wrench: Wrench,
  stamp: Stamp,
  webhook: Webhook,
  plug: Plug,
  'mail-open': MailOpen,
  variable: Variable,
  // BLOCK COMMENT: SYSTEM ADMIN MODULE ICONS
  permissions: Lock,
  backup: Database,
  domains: Globe,
  messages: MessageCircle,
};

export interface RenderNodeIconOptions {
  icon?: unknown;
  themeColor?: string;
  size?: number;
  className?: string;
  fallbackIcon?: string | ComponentType<any>;
}

/* ============================================================================
   BLOCK COMMENT: THEME COLOR ICON & CONTAINER STYLING
   Applies themeColor directly to the node icon and uses a light-tinted
   container background so the icon color remains visible alongside the
   themeColor left border.
   ============================================================================ */
export function renderNodeIcon(
  icon?: unknown,
  themeColor?: string,
  options?: Omit<RenderNodeIconOptions, 'icon' | 'themeColor'>,
): React.ReactElement {
  const size = options?.size;
  const className = options?.className;
  const style = themeColor ? { color: themeColor } : undefined;
  const iconProps = {
    ...(size !== undefined || !className ? { size: size ?? 20 } : {}),
    ...(className ? { className } : {}),
    ...(style ? { style } : {}),
  };

  const resolveFallback = (): ComponentType<any> => {
    const fb = options?.fallbackIcon;
    if (typeof fb === 'string') {
      return IconMap[fb.toLowerCase()] || IconMap[fb] || Bot;
    }
    return fb || Bot;
  };

  const FallbackComponent = resolveFallback();

  if (!icon) {
    return <FallbackComponent {...iconProps} />;
  }

  // Handle emoji icons (some built-in nodes use emojis)
  if (typeof icon === 'string' && icon.length <= 2 && /\p{Emoji}/u.test(icon)) {
    return <span className={className || 'text-sm text-gray-500'}>{icon}</span>;
  }

  const IconComponent =
    typeof icon === 'string'
      ? IconMap[icon.toLowerCase()] || IconMap[icon] || FallbackComponent
      : typeof icon === 'function' || (typeof icon === 'object' && icon !== null)
        ? (icon as ComponentType<any>)
        : FallbackComponent;
  return <IconComponent {...iconProps} />;
}

export type PlatformNodeTypeKey = 'trigger' | 'node' | 'tool' | 'agent';

export interface NodeTypeBadgeConfig {
  key: PlatformNodeTypeKey;
  label: string;
  iconName: string;
  badgeClass: string;
}

/* ============================================================================
   BLOCK COMMENT: CANONICAL PLATFORM NODE TYPE ICON DEFINITIONS
   Maintains the icon name, accessible label, and semantic badge token classes
   for Trigger / Node / Tool / Agent in a single common source.
   ============================================================================ */
export const NODE_TYPE_ICON_CONFIG: Record<PlatformNodeTypeKey, NodeTypeBadgeConfig> = {
  trigger: {
    key: 'trigger',
    label: 'Trigger',
    iconName: 'zap',
    badgeClass: 'bg-warning-container text-on-warning-container',
  },
  node: {
    key: 'node',
    label: 'Node',
    iconName: 'box',
    badgeClass: 'bg-secondary text-muted-foreground',
  },
  tool: {
    key: 'tool',
    label: 'Tool',
    iconName: 'wrench',
    badgeClass: 'bg-success-container text-on-success-container',
  },
  agent: {
    key: 'agent',
    label: 'Agent',
    iconName: 'bot',
    badgeClass: 'bg-primary/10 text-primary',
  },
};

export function resolveNodeTypeBadgeMeta(
  nodeType?: string | null,
  taxonomy?: string | null,
  isConfiguredTool = false,
): NodeTypeBadgeConfig {
  const nt = (nodeType || '').toUpperCase();
  const tax = (taxonomy || '').toLowerCase();

  if (isConfiguredTool || nt === 'TOOL') {
    return NODE_TYPE_ICON_CONFIG.tool;
  }
  if (nt === 'TRIGGER' || tax === 'triggers') {
    return NODE_TYPE_ICON_CONFIG.trigger;
  }
  if (nt === 'AGENT' || tax === 'agents') {
    return NODE_TYPE_ICON_CONFIG.agent;
  }
  if (tax === 'tools' && !nt) {
    return NODE_TYPE_ICON_CONFIG.tool;
  }
  return NODE_TYPE_ICON_CONFIG.node;
}

export function renderNodeTypeIconBadge(
  nodeType?: string | null,
  taxonomy?: string | null,
  isConfiguredTool = false,
): React.ReactElement {
  const { key, label, iconName, badgeClass } = resolveNodeTypeBadgeMeta(
    nodeType,
    taxonomy,
    isConfiguredTool,
  );
  return (
    <Tooltip content={label}>
      <span
        tabIndex={0}
        aria-label={label}
        data-testid={`node-type-icon-${key}`}
        className={`inline-flex h-6 w-6 items-center justify-center rounded-lg border border-border/60 outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${badgeClass}`}
      >
        {renderNodeIcon(iconName, undefined, {
          className: 'h-3.5 w-3.5 shrink-0',
          fallbackIcon: iconName,
        })}
      </span>
    </Tooltip>
  );
}

export { renderNodeIcon as renderIcon };

export default IconMap;
