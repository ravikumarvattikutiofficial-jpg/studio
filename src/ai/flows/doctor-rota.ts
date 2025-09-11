
'use server';
/**
 * @fileOverview A Genkit flow for fetching and structuring the doctor's daily rota.
 *
 * - getDoctorRota - A function that retrieves and organizes patient and doctor data for the day.
 * - DoctorRotaRequest - The input type for the getDoctorRota function.
 * - DoctorRotaResponse - The return type for the getDoctorRota function.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import {
  collection,
  query,
  where,
  getDocs,
  Timestamp,
  orderBy,
  startOfDay,
  endOfDay,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type {
  Patient,
  Doctor,
  Department,
  UserProfile,
  DoctorRota,
} from '@/lib/types';

export const DoctorRotaRequestSchema = z.object({
  userProfile: z.any().describe('The profile of the user making the request.'),
});
export type DoctorRotaRequest = z.infer<typeof DoctorRotaRequestSchema>;

export const DoctorRotaResponseSchema = z.object({
  departments: z.custom<DoctorRota>().describe('Structured rota data.'),
  totalCompleted: z.number(),
  totalPending: z.number(),
  totalLabPending: z.number(),
  totalRadiologyPending: z.number(),
});

export type DoctorRotaResponse = z.infer<typeof DoctorRotaResponseSchema>;

export async function getDoctorRota(
  input: DoctorRotaRequest,
): Promise<DoctorRotaResponse> {
  return getDoctorRotaFlow(input);
}

const getDoctorRotaFlow = ai.defineFlow(
  {
    name: 'getDoctorRotaFlow',
    inputSchema: DoctorRotaRequestSchema,
    outputSchema: DoctorRotaResponseSchema,
  },
  async ({ userProfile }) => {
    const todayStart = Timestamp.fromDate(startOfDay(new Date()));
    const todayEnd = Timestamp.fromDate(endOfDay(new Date()));

    const deptQuery = query(collection(db, 'departments'), orderBy('name'));
    const doctorQuery = query(collection(db, 'doctors'), orderBy('name'));
    const patientQuery = query(
      collection(db, 'patients'),
      where('registeredAt', '>=', todayStart),
      where('registeredAt', '<=', todayEnd),
    );

    const [deptSnapshot, doctorSnapshot, patientSnapshot] = await Promise.all([
      getDocs(deptQuery),
      getDocs(doctorQuery),
      getDocs(patientQuery),
    ]);

    const allPatients = patientSnapshot.docs.map(
      (doc) =>
        ({
          id: doc.id,
          ...doc.data(),
          // Ensure registeredAt is a string for serialization
          registeredAt: (doc.data().registeredAt as Timestamp)
            .toDate()
            .toISOString(),
        }) as Patient,
    );
    const allDoctors = doctorSnapshot.docs.map(
      (doc) =>
        ({
          id: doc.id,
          ...doc.data(),
        }) as Omit<
          Doctor,
          | 'patients'
          | 'completedCount'
          | 'pendingCount'
          | 'labPendingCount'
          | 'radiologyPendingCount'
        >,
    );

    const patientsByDoctor: Record<string, Patient[]> = {};
    allPatients.forEach((p) => {
      const doctorName = p.doctorName.toUpperCase();
      if (!patientsByDoctor[doctorName]) {
        patientsByDoctor[doctorName] = [];
      }
      patientsByDoctor[doctorName].push(p);
    });

    let deptsFromDb = deptSnapshot.docs
      .map((deptDoc) => {
        const deptName = deptDoc.data().name.toUpperCase();

        const doctorsInDept = allDoctors
          .filter((d) => d.department.toUpperCase() === deptName)
          .map((d) => {
            const statusOrder = { PENDING: 0, COMPLETED: 1 };
            const doctorPatients = (
              patientsByDoctor[d.name.toUpperCase()] || []
            ).sort((a, b) => {
              const statusA = (statusOrder as any)[a.status] ?? 2;
              const statusB = (statusOrder as any)[b.status] ?? 2;
              if (statusA !== statusB) {
                return statusA - statusB;
              }
              return a.patientName.localeCompare(b.patientName);
            });

            const counts = {
              completed: 0,
              pending: 0,
              labPending: 0,
              radiologyPending: 0,
            };

            doctorPatients.forEach((p) => {
              if (p.status === 'COMPLETED') {
                counts.completed++;
              } else {
                if (!p.doctorHasSaved) {
                  counts.pending++;
                }
                if (p.labTests?.status === 'REQUESTED') {
                  counts.labPending++;
                }
                if (p.radiology?.plan?.status === 'REQUESTED') {
                  counts.radiologyPending++;
                }
              }
            });

            return {
              ...d,
              patients: doctorPatients,
              completedCount: counts.completed,
              pendingCount: counts.pending,
              labPendingCount: counts.labPending,
              radiologyPendingCount: counts.radiologyPending,
            };
          })
          .filter((d) => d.patients.length > 0);

        const deptCounts = doctorsInDept.reduce(
          (acc, doc) => {
            acc.completed += doc.completedCount;
            acc.pending += doc.pendingCount;
            acc.labPending += doc.labPendingCount;
            acc.radiologyPending += doc.radiologyPendingCount;
            return acc;
          },
          { completed: 0, pending: 0, labPending: 0, radiologyPending: 0 },
        );

        return {
          id: deptDoc.id,
          name: deptName,
          doctors: doctorsInDept,
          completedCount: deptCounts.completed,
          pendingCount: deptCounts.pending,
          labPendingCount: deptCounts.labPending,
          radiologyPendingCount: deptCounts.radiologyPending,
        };
      })
      .filter((d) => d.doctors.flatMap((doc) => doc.patients).length > 0);

    // PERMISSION CHECK
    const isAdmin = userProfile?.permissions?.admin?.read === true;
    let visibleDepts = deptsFromDb;

    if (!isAdmin) {
      const allowedDepts =
        userProfile?.departmentAccess?.map((d: string) => d.toUpperCase()) ||
        [];
      visibleDepts = deptsFromDb.filter((d) =>
        allowedDepts.includes(d.name.toUpperCase()),
      );
    }

    visibleDepts = visibleDepts.sort((a, b) => {
      const aHasPending =
        a.pendingCount > 0 ||
        a.labPendingCount > 0 ||
        a.radiologyPendingCount > 0;
      const bHasPending =
        b.pendingCount > 0 ||
        b.labPendingCount > 0 ||
        b.radiologyPendingCount > 0;

      if (aHasPending && !bHasPending) return -1;
      if (!aHasPending && bHasPending) return 1;
      return a.name.localeCompare(b.name);
    });

    const totalCompleted = visibleDepts.reduce(
      (acc, d) => acc + d.completedCount,
      0,
    );
    const totalPending = visibleDepts.reduce(
      (acc, d) => acc + d.pendingCount,
      0,
    );
    const totalLabPending = visibleDepts.reduce(
      (acc, d) => acc + d.labPendingCount,
      0,
    );
    const totalRadiologyPending = visibleDepts.reduce(
      (acc, d) => acc + d.radiologyPendingCount,
      0,
    );

    return {
      departments: visibleDepts,
      totalCompleted,
      totalPending,
      totalLabPending,
      totalRadiologyPending,
    };
  },
);
