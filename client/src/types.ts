export interface Asset {
  id: number;
  symbol: string;
  name: string;
  precision: number;
  withdrawal_fee: string;
  is_tradable: boolean;
  is_withdrawable: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface Wallet {
  id: number;
  user_id: number;
  asset_id: number;
  balance_available: string;
  balance_locked: string;
  is_primary: boolean;
  created_at: string;
  updated_at: string;
  asset?: Asset;
}

export interface Trade {
  id: number;
  market: string;
  buy_order_id: number;
  sell_order_id: number;
  taker_user_id: number;
  maker_user_id: number;
  price: string;
  quantity: string;
  quote_quantity: string;
  taker_side: "buy" | "sell";
  meta?: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

export interface Order {
  id: number;
  user_id: number;
  market: string;
  side: "buy" | "sell";
  type: string;
  price: string | null;
  quantity: string;
  quantity_filled: string;
  quote_quantity_filled: string;
  status: "open" | "partially_filled" | "filled" | "cancelled" | "expired";
  trigger_price: string | null;
  post_only: boolean;
  expires_at: string | null;
  meta?: Record<string, unknown> | null;
  cancelled_at: string | null;
  created_at: string;
  updated_at: string;
  buy_trades?: Trade[];
  sell_trades?: Trade[];
}

export interface KycDocument {
  id: number;
  user_id: number;
  doc_type: string;
  storage_disk: string;
  file_path: string;
  original_filename: string;
  status: string;
  reviewer_id: number | null;
  reviewed_at: string | null;
  notes: string | null;
  metadata?: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
  user?: ApiUser;
}

export interface AuditLog {
  id: number;
  actor_user_id: number | null;
  action: string;
  target_type: string | null;
  target_id: number | null;
  ip: string | null;
  user_agent: string | null;
  metadata?: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
  actor?: ApiUser | null;
}

export interface Transaction {
  id: number;
  user_id: number;
  asset_id: number;
  type: "deposit" | "withdraw";
  amount: string;
  status: string;
  reference: string;
  external_address: string | null;
  approved_at: string | null;
  reviewer_id: number | null;
  notes: string | null;
  meta?: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
  asset?: Asset;
  reviewer?: ApiUser | null;
  user?: ApiUser;
}

export interface SystemFlags {
  trading_paused: boolean;
  order_rate_limit_per_minute: number;
}

export interface ApiUser {
  id: number;
  name: string;
  email: string;
  role: "user" | "admin";
  kyc_status: string;
  is_frozen: boolean;
  email_verified_at?: string | null;
  two_factor_enabled?: boolean;
  password_changed_at?: string | null;
  last_login_at: string | null;
  last_login_ip: string | null;
  created_at?: string;
  updated_at?: string;
  wallets?: Wallet[];
  system_flags?: SystemFlags;
}

export interface AuthResponse {
  token: string;
  user: ApiUser;
}

export interface PaginatedResponse<T> {
  data: T[];
  current_page: number;
  per_page: number;
  total: number;
}
