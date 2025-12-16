"use client";

import React, { createContext, useContext, useEffect, useState } from 'react';
import { Activity } from '@/types';
import { supabase, isSupabaseConfigured } from '@/lib/supabaseClient';

interface ActivityContextType {
    activities: Activity[];
    addActivity: (activity: Omit<Activity, 'id'>) => Promise<void>;
    updateActivity: (id: string, updates: Partial<Activity>) => Promise<void>;
    deleteActivity: (id: string) => Promise<void>;
    loading: boolean;
    isDemoMode: boolean;
}

const ActivityContext = createContext<ActivityContextType | undefined>(undefined);

const DEMO_DATA: Activity[] = [
    {
        id: '1',
        title: 'Opening: El mundo esperarás',
        type: 'Coreografía',
        status: 'Terminado',
        targetDate: new Date(2025, 11, 20).toISOString(),
        isImportant: true,
        organizers: ['Andrés', 'Alba'],
        notes: 'Revisar posiciones finales.',
    },
    {
        id: '2',
        title: 'Solo de Gabriel: "Quiero ser"',
        type: 'Canto',
        status: 'En proceso',
        targetDate: new Date(2025, 11, 22).toISOString(),
        isImportant: false,
        organizers: ['Inés'],
    },
];

export function ActivityProvider({ children }: { children: React.ReactNode }) {
    const [activities, setActivities] = useState<Activity[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (isSupabaseConfigured && supabase) {
            // SUPABASE MODE
            const fetchActivities = async () => {
                const { data, error } = await supabase
                    .from('activities')
                    .select('*')
                    .order('targetDate', { ascending: true });

                if (error) {
                    console.error('Error fetching activities:', error);
                } else {
                    setActivities(data as Activity[] || []);
                }
                setLoading(false);
            };

            fetchActivities();

            const channel = supabase
                .channel('activities_channel')
                .on(
                    'postgres_changes',
                    { event: '*', schema: 'public', table: 'activities' },
                    (payload) => {
                        if (payload.eventType === 'INSERT') {
                            setActivities((prev) => [...prev, payload.new as Activity]);
                        } else if (payload.eventType === 'UPDATE') {
                            setActivities((prev) =>
                                prev.map((act) => (act.id === payload.new.id ? (payload.new as Activity) : act))
                            );
                        } else if (payload.eventType === 'DELETE') {
                            setActivities((prev) => prev.filter((act) => act.id !== payload.old.id));
                        }
                    }
                )
                .subscribe();

            return () => {
                supabase.removeChannel(channel);
            };

        } else {
            // LOCALSTORAGE MODE (DEMO)
            const saved = localStorage.getItem('serafis-activities');
            if (saved) {
                setActivities(JSON.parse(saved));
            } else {
                setActivities(DEMO_DATA);
            }
            setLoading(false);
        }
    }, []);

    // Sync to LocalStorage in Demo Mode
    useEffect(() => {
        if (!isSupabaseConfigured && !loading) {
            localStorage.setItem('serafis-activities', JSON.stringify(activities));
        }
    }, [activities, loading]);

    const addActivity = async (activity: Omit<Activity, 'id'>) => {
        if (isSupabaseConfigured && supabase) {
            await supabase.from('activities').insert([activity]);
        } else {
            const newActivity = { ...activity, id: crypto.randomUUID() };
            setActivities((prev) => [...prev, newActivity]);
        }
    };

    const updateActivity = async (id: string, updates: Partial<Activity>) => {
        setActivities((prev) =>
            prev.map((act) => (act.id === id ? { ...act, ...updates } : act))
        );

        if (isSupabaseConfigured && supabase) {
            await supabase.from('activities').update(updates).eq('id', id);
        }
    };

    const deleteActivity = async (id: string) => {
        setActivities((prev) => prev.filter((act) => act.id !== id));

        if (isSupabaseConfigured && supabase) {
            await supabase.from('activities').delete().eq('id', id);
        }
    };

    return (
        <ActivityContext.Provider
            value={{
                activities,
                addActivity,
                updateActivity,
                deleteActivity,
                loading,
                isDemoMode: !isSupabaseConfigured
            }}
        >
            {children}
        </ActivityContext.Provider>
    );
}

export function useActivities() {
    const context = useContext(ActivityContext);
    if (context === undefined) {
        throw new Error('useActivities must be used within an ActivityProvider');
    }
    return context;
}
