
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "care_permissions": {
                  Row: {
                    "can_edit": boolean,"editor_id": string,"owner_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "can_edit": boolean,"editor_id": string,"owner_id": string,"updated_at"?: string
                  }
                  Update: {
                    "can_edit"?: boolean,"editor_id"?: string,"owner_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "care_permissions_editor_id_fkey"
      columns: ["editor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "care_permissions_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"doses": {
                  Row: {
                    "acted_at": string | null,"acted_by": string | null,"as_needed": boolean,"for_user_id": string,"group_id": string | null,"id": string,"local_date": string | null,"medicine_id": string,"quantity_used": number | null,"revision": number,"schedule_id": string | null,"scheduled_at": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "acted_at"?: string | null,"acted_by"?: string | null,"as_needed"?: boolean,"for_user_id": string,"group_id"?: string | null,"id"?: string,"local_date"?: string | null,"medicine_id": string,"quantity_used"?: number | null,"revision"?: number,"schedule_id"?: string | null,"scheduled_at": string,"status"?: string
                  }
                  Update: {
                    "acted_at"?: string | null,"acted_by"?: string | null,"as_needed"?: boolean,"for_user_id"?: string,"group_id"?: string | null,"id"?: string,"local_date"?: string | null,"medicine_id"?: string,"quantity_used"?: number | null,"revision"?: number,"schedule_id"?: string | null,"scheduled_at"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "doses_acted_by_fkey"
      columns: ["acted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "doses_for_user_id_fkey"
      columns: ["for_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "doses_medicine_fkey"
      columns: ["medicine_id","for_user_id"]
isOneToOne: false
      referencedRelation: "medicines"
      referencedColumns: ["id","for_user_id"]
    }
                  ]
                },"group_invites": {
                  Row: {
                    "code": string,"created_by": string,"expires_at": string,"group_id": string,"max_uses": number,"uses": number
                  }
                  ComputedFields: never
                  Insert: {
                    "code"?: string,"created_by": string,"expires_at": string,"group_id": string,"max_uses": number,"uses"?: number
                  }
                  Update: {
                    "code"?: string,"created_by"?: string,"expires_at"?: string,"group_id"?: string,"max_uses"?: number,"uses"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "group_invites_group_id_created_by_fkey"
      columns: ["group_id","created_by"]
isOneToOne: false
      referencedRelation: "group_members"
      referencedColumns: ["group_id","user_id"]
    },{
      foreignKeyName: "group_invites_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    }
                  ]
                },"group_members": {
                  Row: {
                    "group_id": string,"joined_at": string,"role": string,"shares_medicines": boolean | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "group_id": string,"joined_at"?: string,"role"?: string,"shares_medicines"?: boolean | null,"user_id": string
                  }
                  Update: {
                    "group_id"?: string,"joined_at"?: string,"role"?: string,"shares_medicines"?: boolean | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "group_members_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "group_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"groups": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"name": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "groups_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"medicines": {
                  Row: {
                    "active": boolean,"added_by": string | null,"colour": string | null,"dose_text": string,"end_date": string | null,"expiry_date": string | null,"food": string | null,"for_user_id": string,"group_id": string | null,"id": string,"name": string,"notes": string | null,"photo_key": string | null,"quantity": number | null,"repeat_every": number | null,"repeat_kind": string,"shape": string | null,"start_date": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"added_by"?: string | null,"colour"?: string | null,"dose_text": string,"end_date"?: string | null,"expiry_date"?: string | null,"food"?: string | null,"for_user_id": string,"group_id"?: string | null,"id"?: string,"name": string,"notes"?: string | null,"photo_key"?: string | null,"quantity"?: number | null,"repeat_every"?: number | null,"repeat_kind"?: string,"shape"?: string | null,"start_date": string
                  }
                  Update: {
                    "active"?: boolean,"added_by"?: string | null,"colour"?: string | null,"dose_text"?: string,"end_date"?: string | null,"expiry_date"?: string | null,"food"?: string | null,"for_user_id"?: string,"group_id"?: string | null,"id"?: string,"name"?: string,"notes"?: string | null,"photo_key"?: string | null,"quantity"?: number | null,"repeat_every"?: number | null,"repeat_kind"?: string,"shape"?: string | null,"start_date"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "medicines_added_by_fkey"
      columns: ["added_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "medicines_for_user_id_fkey"
      columns: ["for_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "medicines_home_group_fkey"
      columns: ["group_id","for_user_id"]
isOneToOne: false
      referencedRelation: "group_members"
      referencedColumns: ["group_id","user_id"]
    }
                  ]
                },"nudges": {
                  Row: {
                    "channel": string,"created_at": string,"dose_id": string,"from_user_id": string,"id": string,"to_user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "channel": string,"created_at"?: string,"dose_id": string,"from_user_id"?: string,"id"?: string,"to_user_id": string
                  }
                  Update: {
                    "channel"?: string,"created_at"?: string,"dose_id"?: string,"from_user_id"?: string,"id"?: string,"to_user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "nudges_dose_id_to_user_id_fkey"
      columns: ["dose_id","to_user_id"]
isOneToOne: false
      referencedRelation: "doses"
      referencedColumns: ["id","for_user_id"]
    },{
      foreignKeyName: "nudges_from_user_id_fkey"
      columns: ["from_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "nudges_to_user_id_fkey"
      columns: ["to_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"display_name": string,"id": string,"phone": string | null,"timezone": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"display_name": string,"id": string,"phone"?: string | null,"timezone": string
                  }
                  Update: {
                    "created_at"?: string,"display_name"?: string,"id"?: string,"phone"?: string | null,"timezone"?: string
                  }
                  Relationships: [
                    
                  ]
                },"push_tokens": {
                  Row: {
                    "app_level": number,"language": string,"platform": string,"token": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "app_level"?: number,"language"?: string,"platform"?: string,"token": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "app_level"?: number,"language"?: string,"platform"?: string,"token"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_tokens_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"repeat_times": {
                  Row: {
                    "id": string,"medicine_id": string,"time_of_day": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"medicine_id": string,"time_of_day": string
                  }
                  Update: {
                    "id"?: string,"medicine_id"?: string,"time_of_day"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "repeat_times_medicine_id_fkey"
      columns: ["medicine_id"]
isOneToOne: false
      referencedRelation: "medicines"
      referencedColumns: ["id"]
    }
                  ]
                },"schedules": {
                  Row: {
                    "days_of_week": (number)[],"id": string,"medicine_id": string,"time_of_day": string
                  }
                  ComputedFields: never
                  Insert: {
                    "days_of_week"?: (number)[],"id"?: string,"medicine_id": string,"time_of_day": string
                  }
                  Update: {
                    "days_of_week"?: (number)[],"id"?: string,"medicine_id"?: string,"time_of_day"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "schedules_medicine_id_fkey"
      columns: ["medicine_id"]
isOneToOne: false
      referencedRelation: "medicines"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "add_medicine":
{ Args: { "p_colour"?: string,"p_dose_text": string,"p_end_date"?: string,"p_food"?: string,"p_for_user_id": string,"p_group_id": string,"p_medicine_id": string,"p_name": string,"p_notes"?: string,"p_repeat_every"?: number,"p_repeat_kind"?: string,"p_schedules": Json,"p_shape"?: string,"p_start_date": string }; Returns: undefined
                           },
"claim_photo_purges":
{ Args: { "p_limit"?: number }; Returns: {
              "id": number,"photo_key": string
            }[]
                           },
"claim_pushes":
{ Args: { "p_limit"?: number }; Returns: {
              "dose_id": string,"group_id": string,"id": number,"kind": string,"language": string,"token": string
            }[]
                           },
"create_group":
{ Args: { "p_adopt"?: boolean,"p_name": string }; Returns: {
              "created_at": string,
"created_by": string | null,
"id": string,
"name": string
            }
                          SetofOptions: {
        from: "*"
        to: "groups"
        isOneToOne: true
        isSetofReturn: false
      } },
"create_invite":
{ Args: { "p_expires_in_hours"?: number,"p_group_id": string,"p_max_uses"?: number }; Returns: {
              "code": string,
"created_by": string,
"expires_at": string,
"group_id": string,
"max_uses": number,
"uses": number
            }
                          SetofOptions: {
        from: "*"
        to: "group_invites"
        isOneToOne: true
        isSetofReturn: false
      } },
"delete_account":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"finish_photo_purges":
{ Args: { "p_done": (number)[] }; Returns: undefined
                           },
"finish_pushes":
{ Args: { "p_dead_tokens"?: (string)[],"p_done": (number)[] }; Returns: undefined
                           },
"join_group":
{ Args: { "p_code": string }; Returns: Json
                           },
"leave_group":
{ Args: { "p_group_id": string }; Returns: undefined
                           },
"preview_invite":
{ Args: { "p_code": string }; Returns: Json
                           },
"record_as_needed_dose":
{ Args: { "p_dose_id": string,"p_medicine_id": string }; Returns: {
              "acted_at": string | null,
"acted_by": string | null,
"as_needed": boolean,
"for_user_id": string,
"group_id": string | null,
"id": string,
"local_date": string | null,
"medicine_id": string,
"quantity_used": number | null,
"revision": number,
"schedule_id": string | null,
"scheduled_at": string,
"status": string
            }
                          SetofOptions: {
        from: "*"
        to: "doses"
        isOneToOne: true
        isSetofReturn: false
      } },
"register_push_token":
{ Args: { "p_app_level"?: number,"p_language"?: string,"p_token": string }; Returns: undefined
                           },
"remove_member":
{ Args: { "p_group_id": string,"p_user_id": string }; Returns: undefined
                           },
"reserve_photo_upload":
{ Args: { "p_photo_key": string }; Returns: undefined
                           },
"send_nudge":
{ Args: { "p_dose_id": string }; Returns: {
              "next_at": string,"result": string
            }[]
                           },
"set_care_permission":
{ Args: { "p_can_edit": boolean,"p_user_id": string }; Returns: undefined
                           },
"set_dose_status":
{ Args: { "p_acted_at"?: string,"p_dose_id": string,"p_revision": number,"p_status": string }; Returns: {
              "acted_at": string | null,
"acted_by": string | null,
"as_needed": boolean,
"for_user_id": string,
"group_id": string | null,
"id": string,
"local_date": string | null,
"medicine_id": string,
"quantity_used": number | null,
"revision": number,
"schedule_id": string | null,
"scheduled_at": string,
"status": string
            }
                          SetofOptions: {
        from: "*"
        to: "doses"
        isOneToOne: true
        isSetofReturn: false
      } },
"set_group_sharing":
{ Args: { "p_group_id": string,"p_share": boolean }; Returns: undefined
                           },
"set_medicine_photo":
{ Args: { "p_medicine_id": string,"p_photo_key": string,"p_user_id": string }; Returns: undefined
                           },
"set_medicine_stock":
{ Args: { "p_expiry_date": string,"p_medicine_id": string,"p_quantity": number,"p_set_expiry"?: boolean,"p_set_quantity"?: boolean }; Returns: undefined
                           },
"update_medicine":
{ Args: { "p_colour"?: string,"p_dose_text": string,"p_end_date"?: string,"p_food"?: string,"p_medicine_id": string,"p_name": string,"p_notes"?: string,"p_repeat_every"?: number,"p_repeat_kind"?: string,"p_schedules": Json,"p_shape"?: string,"p_start_date": string }; Returns: undefined
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            
          }
        }
} as const
