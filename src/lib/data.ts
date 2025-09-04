// This file contains the mock data for departments and doctors.
// In a real-world application, this data would likely be fetched from a database.

export const departments = [
    { value: 'cardiology', label: 'CARDIOLOGY' },
    { value: 'orthopedics', label: 'ORTHOPEDICS' },
    { value: 'neurology', label: 'NEUROLOGY' },
    { value: 'pediatrics', label: 'PEDIATRICS' },
    { value: 'oncology', label: 'ONCOLOGY' },
    { value: 'dermatology', label: 'DERMATOLOGY' },
];

export const doctorsByDepartment: { [key: string]: { value: string, label: string }[] } = {
    cardiology: [
        { value: 'dr. smith', label: 'DR. SMITH' },
        { value: 'dr. jones', label: 'DR. JONES' },
    ],
    orthopedics: [
        { value: 'dr. nirmal', label: 'DR. NIRMAL' },
        { value: 'dr. brown', label: 'DR. BROWN' },
    ],
    neurology: [
        { value: 'dr. white', label: 'DR. WHITE' },
        { value: 'dr. green', label: 'DR. GREEN' },
    ],
    pediatrics: [
        { value: 'dr. davis', label: 'DR. DAVIS' },
        { value: 'dr. miller', label: 'DR. MILLER' },
    ],
    oncology: [
        { value: 'dr. wilson', label: 'DR. WILSON' },
        { value: 'dr. moore', label: 'DR. MOORE' },
    ],
    dermatology: [
        { value: 'dr. taylor', label: 'DR. TAYLOR' },
        { value: 'dr. anderson', label: 'DR. ANDERSON' },
    ],
};
