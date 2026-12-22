
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "audit_log": {
                  Row: {
                    "action": string,"changed_by": string | null,"created_at": string,"family_id": string | null,"id": string,"new_data": Json | null,"old_data": Json | null,"record_id": string | null,"table_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"changed_by"?: string | null,"created_at"?: string,"family_id"?: string | null,"id"?: string,"new_data"?: Json | null,"old_data"?: Json | null,"record_id"?: string | null,"table_name": string
                  }
                  Update: {
                    "action"?: string,"changed_by"?: string | null,"created_at"?: string,"family_id"?: string | null,"id"?: string,"new_data"?: Json | null,"old_data"?: Json | null,"record_id"?: string | null,"table_name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"calendars": {
                  Row: {
                    "color": string | null,"created_at": string,"deleted_at": string | null,"external_id": string | null,"family_id": string,"id": string,"is_default": boolean,"last_synced_at": string | null,"name": string,"source": string,"sync_token": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "color"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"external_id"?: string | null,"family_id": string,"id"?: string,"is_default"?: boolean,"last_synced_at"?: string | null,"name": string,"source"?: string,"sync_token"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "color"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"external_id"?: string | null,"family_id"?: string,"id"?: string,"is_default"?: boolean,"last_synced_at"?: string | null,"name"?: string,"source"?: string,"sync_token"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "calendars_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"child_guardians": {
                  Row: {
                    "child_id": string,"created_at": string,"family_id": string,"id": string,"member_id": string,"relationship": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "child_id": string,"created_at"?: string,"family_id": string,"id"?: string,"member_id": string,"relationship"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "child_id"?: string,"created_at"?: string,"family_id"?: string,"id"?: string,"member_id"?: string,"relationship"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "child_guardians_child_id_fkey"
      columns: ["child_id"]
isOneToOne: false
      referencedRelation: "children"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "child_guardians_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "child_guardians_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    }
                  ]
                },"child_milestones": {
                  Row: {
                    "child_id": string,"created_at": string,"created_by": string | null,"deleted_at": string | null,"family_id": string,"id": string,"notes": string | null,"occurred_on": string,"title": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "child_id": string,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"family_id": string,"id"?: string,"notes"?: string | null,"occurred_on": string,"title": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "child_id"?: string,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"family_id"?: string,"id"?: string,"notes"?: string | null,"occurred_on"?: string,"title"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "child_milestones_child_id_fkey"
      columns: ["child_id"]
isOneToOne: false
      referencedRelation: "children"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "child_milestones_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"children": {
                  Row: {
                    "color": string,"created_at": string,"created_by": string | null,"date_of_birth": string | null,"deleted_at": string | null,"family_id": string,"first_name": string,"gender": string | null,"id": string,"important_info": string | null,"last_name": string | null,"notes": string | null,"photo_path": string | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "color"?: string,"created_at"?: string,"created_by"?: string | null,"date_of_birth"?: string | null,"deleted_at"?: string | null,"family_id": string,"first_name": string,"gender"?: string | null,"id"?: string,"important_info"?: string | null,"last_name"?: string | null,"notes"?: string | null,"photo_path"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "color"?: string,"created_at"?: string,"created_by"?: string | null,"date_of_birth"?: string | null,"deleted_at"?: string | null,"family_id"?: string,"first_name"?: string,"gender"?: string | null,"id"?: string,"important_info"?: string | null,"last_name"?: string | null,"notes"?: string | null,"photo_path"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "children_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"dashboard_configs": {
                  Row: {
                    "created_at": string,"day_brightness": number,"device_id": string,"dim_brightness": number,"family_id": string,"id": string,"mode": Database["public"]['Enums']["dashboard_mode"],"night_ends": string,"night_starts": string,"photo_interval_seconds": number,"photo_slideshow": boolean,"pin_enabled": boolean,"privacy_mode": boolean,"screensaver_after_minutes": number | null,"theme": string,"updated_at": string,"visible_child_ids": (string)[],"visible_member_ids": (string)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"day_brightness"?: number,"device_id": string,"dim_brightness"?: number,"family_id": string,"id"?: string,"mode"?: Database["public"]['Enums']["dashboard_mode"],"night_ends"?: string,"night_starts"?: string,"photo_interval_seconds"?: number,"photo_slideshow"?: boolean,"pin_enabled"?: boolean,"privacy_mode"?: boolean,"screensaver_after_minutes"?: number | null,"theme"?: string,"updated_at"?: string,"visible_child_ids"?: (string)[],"visible_member_ids"?: (string)[]
                  }
                  Update: {
                    "created_at"?: string,"day_brightness"?: number,"device_id"?: string,"dim_brightness"?: number,"family_id"?: string,"id"?: string,"mode"?: Database["public"]['Enums']["dashboard_mode"],"night_ends"?: string,"night_starts"?: string,"photo_interval_seconds"?: number,"photo_slideshow"?: boolean,"pin_enabled"?: boolean,"privacy_mode"?: boolean,"screensaver_after_minutes"?: number | null,"theme"?: string,"updated_at"?: string,"visible_child_ids"?: (string)[],"visible_member_ids"?: (string)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "dashboard_configs_device_id_fkey"
      columns: ["device_id"]
isOneToOne: true
      referencedRelation: "dashboard_devices"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "dashboard_configs_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"dashboard_device_secrets": {
                  Row: {
                    "created_at": string,"device_id": string,"failed_attempts": number,"family_id": string,"locked_until": string | null,"pin_hash": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"device_id": string,"failed_attempts"?: number,"family_id": string,"locked_until"?: string | null,"pin_hash"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"device_id"?: string,"failed_attempts"?: number,"family_id"?: string,"locked_until"?: string | null,"pin_hash"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "dashboard_device_secrets_device_id_fkey"
      columns: ["device_id"]
isOneToOne: true
      referencedRelation: "dashboard_devices"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "dashboard_device_secrets_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"dashboard_devices": {
                  Row: {
                    "created_at": string,"family_id": string,"id": string,"last_seen_at": string | null,"member_id": string,"name": string,"revoked_at": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"family_id": string,"id"?: string,"last_seen_at"?: string | null,"member_id": string,"name"?: string,"revoked_at"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"family_id"?: string,"id"?: string,"last_seen_at"?: string | null,"member_id"?: string,"name"?: string,"revoked_at"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "dashboard_devices_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "dashboard_devices_member_id_fkey"
      columns: ["member_id"]
isOneToOne: true
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    }
                  ]
                },"dashboard_pairing_codes": {
                  Row: {
                    "attempts": number,"code_hash": string,"created_at": string,"created_by": string | null,"device_name": string,"expires_at": string,"family_id": string,"id": string,"updated_at": string,"used_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"code_hash": string,"created_at"?: string,"created_by"?: string | null,"device_name"?: string,"expires_at"?: string,"family_id": string,"id"?: string,"updated_at"?: string,"used_at"?: string | null
                  }
                  Update: {
                    "attempts"?: number,"code_hash"?: string,"created_at"?: string,"created_by"?: string | null,"device_name"?: string,"expires_at"?: string,"family_id"?: string,"id"?: string,"updated_at"?: string,"used_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "dashboard_pairing_codes_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"dashboard_widgets": {
                  Row: {
                    "config_id": string,"created_at": string,"enabled": boolean,"family_id": string,"id": string,"mode": Database["public"]['Enums']["dashboard_mode"],"position": number,"size": Database["public"]['Enums']["widget_size"],"updated_at": string,"widget_key": string
                  }
                  ComputedFields: never
                  Insert: {
                    "config_id": string,"created_at"?: string,"enabled"?: boolean,"family_id": string,"id"?: string,"mode": Database["public"]['Enums']["dashboard_mode"],"position"?: number,"size"?: Database["public"]['Enums']["widget_size"],"updated_at"?: string,"widget_key": string
                  }
                  Update: {
                    "config_id"?: string,"created_at"?: string,"enabled"?: boolean,"family_id"?: string,"id"?: string,"mode"?: Database["public"]['Enums']["dashboard_mode"],"position"?: number,"size"?: Database["public"]['Enums']["widget_size"],"updated_at"?: string,"widget_key"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "dashboard_widgets_config_id_fkey"
      columns: ["config_id"]
isOneToOne: false
      referencedRelation: "dashboard_configs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "dashboard_widgets_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"document_associations": {
                  Row: {
                    "child_id": string | null,"created_at": string,"document_id": string,"family_id": string,"id": string,"medical_appointment_id": string | null,"updated_at": string,"vaccination_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "child_id"?: string | null,"created_at"?: string,"document_id": string,"family_id": string,"id"?: string,"medical_appointment_id"?: string | null,"updated_at"?: string,"vaccination_id"?: string | null
                  }
                  Update: {
                    "child_id"?: string | null,"created_at"?: string,"document_id"?: string,"family_id"?: string,"id"?: string,"medical_appointment_id"?: string | null,"updated_at"?: string,"vaccination_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "document_associations_child_id_fkey"
      columns: ["child_id"]
isOneToOne: false
      referencedRelation: "children"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "document_associations_document_id_fkey"
      columns: ["document_id"]
isOneToOne: false
      referencedRelation: "documents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "document_associations_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "document_associations_medical_appointment_id_fkey"
      columns: ["medical_appointment_id"]
isOneToOne: false
      referencedRelation: "medical_appointments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "document_associations_vaccination_id_fkey"
      columns: ["vaccination_id"]
isOneToOne: false
      referencedRelation: "vaccinations"
      referencedColumns: ["id"]
    }
                  ]
                },"documents": {
                  Row: {
                    "created_at": string,"created_by": string | null,"deleted_at": string | null,"family_id": string,"id": string,"is_sensitive": boolean,"kind": string,"mime_type": string | null,"size_bytes": number | null,"storage_path": string,"title": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"family_id": string,"id"?: string,"is_sensitive"?: boolean,"kind"?: string,"mime_type"?: string | null,"size_bytes"?: number | null,"storage_path": string,"title": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"family_id"?: string,"id"?: string,"is_sensitive"?: boolean,"kind"?: string,"mime_type"?: string | null,"size_bytes"?: number | null,"storage_path"?: string,"title"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "documents_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"emergency_contacts": {
                  Row: {
                    "child_id": string | null,"created_at": string,"deleted_at": string | null,"family_id": string,"id": string,"name": string,"notes": string | null,"phone": string | null,"relationship": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "child_id"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"family_id": string,"id"?: string,"name": string,"notes"?: string | null,"phone"?: string | null,"relationship"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "child_id"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"family_id"?: string,"id"?: string,"name"?: string,"notes"?: string | null,"phone"?: string | null,"relationship"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "emergency_contacts_child_id_fkey"
      columns: ["child_id"]
isOneToOne: false
      referencedRelation: "children"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "emergency_contacts_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"event_attendees": {
                  Row: {
                    "child_id": string | null,"created_at": string,"event_id": string,"family_id": string,"id": string,"member_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "child_id"?: string | null,"created_at"?: string,"event_id": string,"family_id": string,"id"?: string,"member_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "child_id"?: string | null,"created_at"?: string,"event_id"?: string,"family_id"?: string,"id"?: string,"member_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_attendees_child_id_fkey"
      columns: ["child_id"]
isOneToOne: false
      referencedRelation: "children"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_attendees_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_attendees_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_attendees_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    }
                  ]
                },"event_categories": {
                  Row: {
                    "color": string,"created_at": string,"deleted_at": string | null,"family_id": string,"icon": string,"id": string,"is_health": boolean,"key": string,"name": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "color": string,"created_at"?: string,"deleted_at"?: string | null,"family_id": string,"icon"?: string,"id"?: string,"is_health"?: boolean,"key": string,"name": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "color"?: string,"created_at"?: string,"deleted_at"?: string | null,"family_id"?: string,"icon"?: string,"id"?: string,"is_health"?: boolean,"key"?: string,"name"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_categories_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"event_exceptions": {
                  Row: {
                    "created_at": string,"created_by": string | null,"description": string | null,"ends_at": string | null,"event_id": string,"family_id": string,"id": string,"is_cancelled": boolean,"location": string | null,"original_start": string,"starts_at": string | null,"title": string | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"description"?: string | null,"ends_at"?: string | null,"event_id": string,"family_id": string,"id"?: string,"is_cancelled"?: boolean,"location"?: string | null,"original_start": string,"starts_at"?: string | null,"title"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"description"?: string | null,"ends_at"?: string | null,"event_id"?: string,"family_id"?: string,"id"?: string,"is_cancelled"?: boolean,"location"?: string | null,"original_start"?: string,"starts_at"?: string | null,"title"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_exceptions_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_exceptions_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"event_reminders": {
                  Row: {
                    "created_at": string,"event_id": string,"family_id": string,"id": string,"minutes_before": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"event_id": string,"family_id": string,"id"?: string,"minutes_before": number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"event_id"?: string,"family_id"?: string,"id"?: string,"minutes_before"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_reminders_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_reminders_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"events": {
                  Row: {
                    "all_day": boolean,"calendar_id": string,"category_id": string | null,"color": string | null,"created_at": string,"created_by": string | null,"deleted_at": string | null,"description": string | null,"ends_at": string,"external_etag": string | null,"external_id": string | null,"family_id": string,"id": string,"location": string | null,"recurrence_until": string | null,"rrule": string | null,"sensitivity": Database["public"]['Enums']["event_sensitivity"],"source": string,"starts_at": string,"timezone": string,"title": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "all_day"?: boolean,"calendar_id": string,"category_id"?: string | null,"color"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"description"?: string | null,"ends_at": string,"external_etag"?: string | null,"external_id"?: string | null,"family_id": string,"id"?: string,"location"?: string | null,"recurrence_until"?: string | null,"rrule"?: string | null,"sensitivity"?: Database["public"]['Enums']["event_sensitivity"],"source"?: string,"starts_at": string,"timezone"?: string,"title": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "all_day"?: boolean,"calendar_id"?: string,"category_id"?: string | null,"color"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"description"?: string | null,"ends_at"?: string,"external_etag"?: string | null,"external_id"?: string | null,"family_id"?: string,"id"?: string,"location"?: string | null,"recurrence_until"?: string | null,"rrule"?: string | null,"sensitivity"?: Database["public"]['Enums']["event_sensitivity"],"source"?: string,"starts_at"?: string,"timezone"?: string,"title"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "events_calendar_id_fkey"
      columns: ["calendar_id"]
isOneToOne: false
      referencedRelation: "calendars"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "event_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"families": {
                  Row: {
                    "created_at": string,"created_by": string | null,"deleted_at": string | null,"id": string,"name": string,"timezone": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"id"?: string,"name": string,"timezone"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"id"?: string,"name"?: string,"timezone"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"family_invitations": {
                  Row: {
                    "accepted_at": string | null,"accepted_by": string | null,"created_at": string,"email": string | null,"expires_at": string,"family_id": string,"id": string,"invited_by": string | null,"revoked_at": string | null,"role": Database["public"]['Enums']["family_role"],"token_hash": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"created_at"?: string,"email"?: string | null,"expires_at"?: string,"family_id": string,"id"?: string,"invited_by"?: string | null,"revoked_at"?: string | null,"role"?: Database["public"]['Enums']["family_role"],"token_hash": string,"updated_at"?: string
                  }
                  Update: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"created_at"?: string,"email"?: string | null,"expires_at"?: string,"family_id"?: string,"id"?: string,"invited_by"?: string | null,"revoked_at"?: string | null,"role"?: Database["public"]['Enums']["family_role"],"token_hash"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "family_invitations_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"family_members": {
                  Row: {
                    "color": string,"created_at": string,"deleted_at": string | null,"display_name": string,"family_id": string,"id": string,"role": Database["public"]['Enums']["family_role"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "color"?: string,"created_at"?: string,"deleted_at"?: string | null,"display_name"?: string,"family_id": string,"id"?: string,"role": Database["public"]['Enums']["family_role"],"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "color"?: string,"created_at"?: string,"deleted_at"?: string | null,"display_name"?: string,"family_id"?: string,"id"?: string,"role"?: Database["public"]['Enums']["family_role"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "family_members_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"health_records": {
                  Row: {
                    "child_id": string,"created_at": string,"created_by": string | null,"deleted_at": string | null,"details": string | null,"family_id": string,"id": string,"kind": string,"recorded_on": string,"title": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "child_id": string,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"details"?: string | null,"family_id": string,"id"?: string,"kind": string,"recorded_on"?: string,"title": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "child_id"?: string,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"details"?: string | null,"family_id"?: string,"id"?: string,"kind"?: string,"recorded_on"?: string,"title"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "health_records_child_id_fkey"
      columns: ["child_id"]
isOneToOne: false
      referencedRelation: "children"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "health_records_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"healthcare_providers": {
                  Row: {
                    "address": string | null,"created_at": string,"deleted_at": string | null,"facility": string | null,"family_id": string,"id": string,"name": string,"notes": string | null,"phone": string | null,"specialty": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"facility"?: string | null,"family_id": string,"id"?: string,"name": string,"notes"?: string | null,"phone"?: string | null,"specialty"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "address"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"facility"?: string | null,"family_id"?: string,"id"?: string,"name"?: string,"notes"?: string | null,"phone"?: string | null,"specialty"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "healthcare_providers_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"medical_appointments": {
                  Row: {
                    "address": string | null,"child_id": string,"created_at": string,"created_by": string | null,"deleted_at": string | null,"doctor_name": string | null,"event_id": string,"facility": string | null,"family_id": string,"follow_up_on": string | null,"id": string,"notes": string | null,"provider_id": string | null,"reason": string | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"child_id": string,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"doctor_name"?: string | null,"event_id": string,"facility"?: string | null,"family_id": string,"follow_up_on"?: string | null,"id"?: string,"notes"?: string | null,"provider_id"?: string | null,"reason"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "address"?: string | null,"child_id"?: string,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"doctor_name"?: string | null,"event_id"?: string,"facility"?: string | null,"family_id"?: string,"follow_up_on"?: string | null,"id"?: string,"notes"?: string | null,"provider_id"?: string | null,"reason"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "medical_appointments_child_id_fkey"
      columns: ["child_id"]
isOneToOne: false
      referencedRelation: "children"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "medical_appointments_event_id_fkey"
      columns: ["event_id"]
isOneToOne: true
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "medical_appointments_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "medical_appointments_provider_id_fkey"
      columns: ["provider_id"]
isOneToOne: false
      referencedRelation: "healthcare_providers"
      referencedColumns: ["id"]
    }
                  ]
                },"notification_preferences": {
                  Row: {
                    "created_at": string,"default_event_minutes_before": number,"event_reminders": boolean,"family_activity": boolean,"family_id": string,"health_reminders": boolean,"id": string,"overdue_reminders": boolean,"quiet_hours_end": string | null,"quiet_hours_start": string | null,"show_health_details": boolean,"task_reminders": boolean,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"default_event_minutes_before"?: number,"event_reminders"?: boolean,"family_activity"?: boolean,"family_id": string,"health_reminders"?: boolean,"id"?: string,"overdue_reminders"?: boolean,"quiet_hours_end"?: string | null,"quiet_hours_start"?: string | null,"show_health_details"?: boolean,"task_reminders"?: boolean,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"default_event_minutes_before"?: number,"event_reminders"?: boolean,"family_activity"?: boolean,"family_id"?: string,"health_reminders"?: boolean,"id"?: string,"overdue_reminders"?: boolean,"quiet_hours_end"?: string | null,"quiet_hours_start"?: string | null,"show_health_details"?: boolean,"task_reminders"?: boolean,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_preferences_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "attempts": number,"body": string | null,"claimed_at": string | null,"created_at": string,"data": NonNullable<Json>,"dedupe_key": string,"failed_at": string | null,"family_id": string,"id": string,"kind": string,"last_error": string | null,"read_at": string | null,"scheduled_for": string,"sent_at": string | null,"title": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"body"?: string | null,"claimed_at"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"dedupe_key": string,"failed_at"?: string | null,"family_id": string,"id"?: string,"kind": string,"last_error"?: string | null,"read_at"?: string | null,"scheduled_for"?: string,"sent_at"?: string | null,"title": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "attempts"?: number,"body"?: string | null,"claimed_at"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"dedupe_key"?: string,"failed_at"?: string | null,"family_id"?: string,"id"?: string,"kind"?: string,"last_error"?: string | null,"read_at"?: string | null,"scheduled_for"?: string,"sent_at"?: string | null,"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"photos": {
                  Row: {
                    "caption": string | null,"created_at": string,"created_by": string | null,"deleted_at": string | null,"family_id": string,"id": string,"show_on_wall": boolean,"storage_path": string,"taken_on": string | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "caption"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"family_id": string,"id"?: string,"show_on_wall"?: boolean,"storage_path": string,"taken_on"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "caption"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"family_id"?: string,"id"?: string,"show_on_wall"?: boolean,"storage_path"?: string,"taken_on"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "photos_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "avatar_path": string | null,"created_at": string,"display_name": string,"id": string,"is_device": boolean,"locale": string,"timezone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_path"?: string | null,"created_at"?: string,"display_name"?: string,"id": string,"is_device"?: boolean,"locale"?: string,"timezone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "avatar_path"?: string | null,"created_at"?: string,"display_name"?: string,"id"?: string,"is_device"?: boolean,"locale"?: string,"timezone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"push_tokens": {
                  Row: {
                    "created_at": string,"device_name": string | null,"id": string,"last_seen_at": string,"platform": string,"token": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"device_name"?: string | null,"id"?: string,"last_seen_at"?: string,"platform": string,"token": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"device_name"?: string | null,"id"?: string,"last_seen_at"?: string,"platform"?: string,"token"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"shopping_items": {
                  Row: {
                    "checked": boolean,"checked_at": string | null,"created_at": string,"created_by": string | null,"deleted_at": string | null,"family_id": string,"id": string,"quantity": string | null,"sort_order": number,"title": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "checked"?: boolean,"checked_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"family_id": string,"id"?: string,"quantity"?: string | null,"sort_order"?: number,"title": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "checked"?: boolean,"checked_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"family_id"?: string,"id"?: string,"quantity"?: string | null,"sort_order"?: number,"title"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "shopping_items_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"task_assignments": {
                  Row: {
                    "created_at": string,"family_id": string,"id": string,"member_id": string,"task_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"family_id": string,"id"?: string,"member_id": string,"task_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"family_id"?: string,"id"?: string,"member_id"?: string,"task_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_assignments_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_assignments_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_assignments_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    }
                  ]
                },"task_categories": {
                  Row: {
                    "color": string,"created_at": string,"deleted_at": string | null,"family_id": string,"icon": string,"id": string,"key": string,"name": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "color": string,"created_at"?: string,"deleted_at"?: string | null,"family_id": string,"icon"?: string,"id"?: string,"key": string,"name": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "color"?: string,"created_at"?: string,"deleted_at"?: string | null,"family_id"?: string,"icon"?: string,"id"?: string,"key"?: string,"name"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_categories_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"tasks": {
                  Row: {
                    "category_id": string | null,"child_id": string | null,"completed_at": string | null,"completed_by": string | null,"created_at": string,"created_by": string | null,"deleted_at": string | null,"description": string | null,"due_at": string | null,"family_id": string,"id": string,"priority": Database["public"]['Enums']["task_priority"],"reminder_minutes_before": number | null,"rrule": string | null,"status": Database["public"]['Enums']["task_status"],"title": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "category_id"?: string | null,"child_id"?: string | null,"completed_at"?: string | null,"completed_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"description"?: string | null,"due_at"?: string | null,"family_id": string,"id"?: string,"priority"?: Database["public"]['Enums']["task_priority"],"reminder_minutes_before"?: number | null,"rrule"?: string | null,"status"?: Database["public"]['Enums']["task_status"],"title": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "category_id"?: string | null,"child_id"?: string | null,"completed_at"?: string | null,"completed_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"description"?: string | null,"due_at"?: string | null,"family_id"?: string,"id"?: string,"priority"?: Database["public"]['Enums']["task_priority"],"reminder_minutes_before"?: number | null,"rrule"?: string | null,"status"?: Database["public"]['Enums']["task_status"],"title"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "tasks_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "task_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_child_id_fkey"
      columns: ["child_id"]
isOneToOne: false
      referencedRelation: "children"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"vaccinations": {
                  Row: {
                    "administered_on": string | null,"child_id": string,"created_at": string,"created_by": string | null,"deleted_at": string | null,"document_id": string | null,"dose_number": number | null,"family_id": string,"id": string,"next_due_on": string | null,"notes": string | null,"provider_id": string | null,"provider_name": string | null,"reminder_event_id": string | null,"updated_at": string,"updated_by": string | null,"vaccine_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "administered_on"?: string | null,"child_id": string,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"document_id"?: string | null,"dose_number"?: number | null,"family_id": string,"id"?: string,"next_due_on"?: string | null,"notes"?: string | null,"provider_id"?: string | null,"provider_name"?: string | null,"reminder_event_id"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"vaccine_name": string
                  }
                  Update: {
                    "administered_on"?: string | null,"child_id"?: string,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"document_id"?: string | null,"dose_number"?: number | null,"family_id"?: string,"id"?: string,"next_due_on"?: string | null,"notes"?: string | null,"provider_id"?: string | null,"provider_name"?: string | null,"reminder_event_id"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"vaccine_name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "vaccinations_child_id_fkey"
      columns: ["child_id"]
isOneToOne: false
      referencedRelation: "children"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vaccinations_document_fk"
      columns: ["document_id"]
isOneToOne: false
      referencedRelation: "documents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vaccinations_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vaccinations_provider_id_fkey"
      columns: ["provider_id"]
isOneToOne: false
      referencedRelation: "healthcare_providers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vaccinations_reminder_event_id_fkey"
      columns: ["reminder_event_id"]
isOneToOne: true
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_invitation":
{ Args: { "p_color"?: string,"p_display_name"?: string,"p_token": string }; Returns: string
                           },
"claim_due_notifications":
{ Args: { "p_limit"?: number }; Returns: {
              "attempts": number,"body": string,"data": Json,"id": string,"quiet_hours_end": string,"quiet_hours_start": string,"timezone": string,"title": string,"tokens": (string)[],"user_id": string
            }[]
                           },
"complete_notifications":
{ Args: { "p_dead_tokens"?: (string)[],"p_results": Json }; Returns: undefined
                           },
"create_family":
{ Args: { "p_color"?: string,"p_display_name"?: string,"p_name": string,"p_timezone"?: string }; Returns: string
                           },
"create_invitation":
{ Args: { "p_email"?: string,"p_family_id": string,"p_role"?: Database["public"]['Enums']["family_role"] }; Returns: {
              "expires_at": string,"invitation_id": string,"token": string
            }[]
                           },
"create_pairing_code":
{ Args: { "p_device_name"?: string,"p_family_id": string }; Returns: {
              "code": string,"expires_at": string
            }[]
                           },
"dashboard_create_appointment":
{ Args: { "p_child_id": string; "p_starts_at": string; "p_ends_at": string; "p_doctor_name"?: string; "p_facility"?: string; "p_address"?: string; "p_reason"?: string; "p_notes"?: string }; Returns: undefined
                           },
"dashboard_create_event":
{ Args: { "p_title": string; "p_starts_at": string; "p_ends_at": string; "p_all_day"?: boolean; "p_category_id"?: string; "p_member_ids"?: string[]; "p_child_ids"?: string[]; "p_rrule"?: string }; Returns: string
                           },
"dashboard_create_shopping_item":
{ Args: { "p_title": string }; Returns: undefined
                           },
"dashboard_create_task":
{ Args: { "p_title": string; "p_description"?: string; "p_category_id"?: string; "p_child_id"?: string; "p_priority"?: Database["public"]['Enums']["task_priority"]; "p_due_at"?: string; "p_rrule"?: string; "p_member_ids"?: string[] }; Returns: undefined
                           },
"dashboard_create_vaccination":
{ Args: { "p_child_id": string; "p_vaccine_name": string; "p_dose_number"?: number; "p_administered_on"?: string; "p_next_due_on"?: string; "p_provider_name"?: string; "p_notes"?: string; "p_create_reminder"?: boolean }; Returns: undefined
                           },
"dashboard_delete_event":
{ Args: { "p_event_id": string; "p_original_start"?: string }; Returns: undefined
                           },
"dashboard_heartbeat":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"dashboard_move_appointment":
{ Args: { "p_event_id": string; "p_starts_at": string; "p_ends_at": string }; Returns: undefined
                           },
"dashboard_update_event":
{ Args: { "p_event_id": string; "p_title": string; "p_starts_at": string; "p_ends_at": string; "p_all_day"?: boolean; "p_category_id"?: string; "p_location"?: string; "p_member_ids"?: string[]; "p_child_ids"?: string[]; "p_rrule"?: string }; Returns: undefined
                           },
"dashboard_update_occurrence":
{ Args: { "p_event_id": string; "p_original_start": string; "p_title": string; "p_starts_at": string; "p_ends_at": string }; Returns: undefined
                           },
"delete_family":
{ Args: { "p_family_id": string }; Returns: undefined
                           },
"dispatch_candidates":
{ Args: { "p_now"?: string }; Returns: Json
                           },
"preview_invitation":
{ Args: { "p_token": string }; Returns: {
              "expires_at": string,"family_name": string,"invited_by_name": string,"role": Database["public"]['Enums']["family_role"]
            }[]
                           },
"redeem_pairing_code":
{ Args: { "p_code": string }; Returns: {
              "device_id": string,"family_id": string
            }[]
                           },
"register_push_token":
{ Args: { "p_device_name"?: string,"p_platform": string,"p_token": string }; Returns: undefined
                           },
"register_web_push":
{ Args: { "p_auth": string,"p_device_name"?: string,"p_endpoint": string,"p_p256dh": string }; Returns: undefined
                           },
"revoke_dashboard_device":
{ Args: { "p_device_id": string }; Returns: undefined
                           },
"save_medical_appointment":
{ Args: { "p_address"?: string,"p_appointment_id"?: string,"p_child_id": string,"p_doctor_name"?: string,"p_ends_at": string,"p_facility"?: string,"p_family_id": string,"p_follow_up_on"?: string,"p_notes"?: string,"p_reason"?: string,"p_reminder_minutes"?: (number)[],"p_starts_at": string,"p_timezone": string }; Returns: string
                           },
"save_vaccination":
{ Args: { "p_administered_on"?: string,"p_child_id": string,"p_create_reminder"?: boolean,"p_dose_number"?: number,"p_family_id": string,"p_next_due_on"?: string,"p_notes"?: string,"p_provider_name"?: string,"p_vaccination_id"?: string,"p_vaccine_name": string }; Returns: string
                           },
"send_test_notification":
{ Args: { "p_family_id": string }; Returns: undefined
                           },
"set_dashboard_pin":
{ Args: { "p_device_id": string,"p_pin": string }; Returns: undefined
                           },
"set_shopping_item_checked":
{ Args: { "p_checked": boolean,"p_item_id": string }; Returns: {
              "checked": boolean,
"checked_at": string | null,
"created_at": string,
"created_by": string | null,
"deleted_at": string | null,
"family_id": string,
"id": string,
"quantity": string | null,
"sort_order": number,
"title": string,
"updated_at": string,
"updated_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "shopping_items"
        isOneToOne: true
        isSetofReturn: false
      } },
"set_task_completed":
{ Args: { "p_completed": boolean,"p_task_id": string }; Returns: {
              "category_id": string | null,
"child_id": string | null,
"completed_at": string | null,
"completed_by": string | null,
"created_at": string,
"created_by": string | null,
"deleted_at": string | null,
"description": string | null,
"due_at": string | null,
"family_id": string,
"id": string,
"priority": Database["public"]['Enums']["task_priority"],
"reminder_minutes_before": number | null,
"rrule": string | null,
"status": Database["public"]['Enums']["task_status"],
"title": string,
"updated_at": string,
"updated_by": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "tasks"
        isOneToOne: true
        isSetofReturn: false
      } },
"unregister_push_token":
{ Args: { "p_token": string }; Returns: undefined
                           },
"unregister_web_push":
{ Args: { "p_endpoint": string }; Returns: undefined
                           },
"verify_dashboard_pin":
{ Args: { "p_pin": string }; Returns: boolean
                           },
"web_push_public_key":
{ Args: never; Returns: string
                           }
          }
          Enums: {
            "dashboard_mode": "overview"|"calendar"|"wall","event_sensitivity": "normal"|"health","family_role": "admin"|"parent"|"caregiver"|"dashboard","task_priority": "low"|"normal"|"high","task_status": "open"|"done","widget_size": "small"|"medium"|"large"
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
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "dashboard_mode": ["overview", "calendar", "wall"],"event_sensitivity": ["normal", "health"],"family_role": ["admin", "parent", "caregiver", "dashboard"],"task_priority": ["low", "normal", "high"],"task_status": ["open", "done"],"widget_size": ["small", "medium", "large"]
          }
        }
} as const
