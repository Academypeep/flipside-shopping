import type { Category, Offer, RequestStatus } from '@/lib/db/types'

type Table<Row, Insert> = {
  Row: Row
  Insert: Insert
  Update: Partial<Insert>
  Relationships: []
}

export interface Database {
  public: {
    Tables: {
      profiles: Table<
        { id: string; display_name: string; avatar_url: string | null; created_at: string },
        { id: string; display_name: string; avatar_url?: string | null }
      >
      requests: Table<
        {
          id: string
          owner_id: string
          title: string
          category: Category
          location: string
          budget_amount: number
          currency: string
          description: string | null
          status: RequestStatus
          created_at: string
          updated_at: string
        },
        {
          owner_id: string
          title: string
          category: Category
          location: string
          budget_amount: number
          currency?: string
          description?: string | null
          status?: RequestStatus
        }
      >
      offers: Table<
        {
          id: string
          request_id: string
          seller_id: string
          amount: number
          notes: string | null
          status: Offer['status']
          created_at: string
        },
        {
          request_id: string
          seller_id: string
          amount: number
          notes?: string | null
          status?: Offer['status']
        }
      >
      conversations: Table<
        {
          id: string
          request_id: string
          offer_id: string
          requester_id: string
          seller_id: string
          created_at: string
        },
        {
          request_id: string
          offer_id: string
          requester_id: string
          seller_id: string
        }
      >
      messages: Table<
        {
          id: string
          conversation_id: string
          sender_id: string
          body: string
          created_at: string
          read_at: string | null
        },
        { conversation_id: string; sender_id: string; body: string }
      >
    }
    Views: Record<string, never>
    Functions: Record<string, never>
    Enums: {
      request_status: RequestStatus
      offer_status: Offer['status']
    }
    CompositeTypes: Record<string, never>
  }
}
