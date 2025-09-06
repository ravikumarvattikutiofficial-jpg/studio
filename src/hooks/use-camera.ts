
"use client";

import { useState, useRef, useCallback } from 'react';

export function useCamera() {
    const videoRef = useRef<HTMLVideoElement>(null);
    const [photo, setPhoto] = useState<string | null>(null);
    const streamRef = useRef<MediaStream | null>(null);

    const getCameraPermission = useCallback(async (): Promise<MediaStream | null> => {
        if (streamRef.current) {
            streamRef.current.getTracks().forEach(track => track.stop());
            streamRef.current = null;
        }
        try {
            const mediaStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
            streamRef.current = mediaStream;
            return mediaStream;
        } catch (error) {
            console.error('Error accessing camera:', error);
            return null;
        }
    }, []);
    
    const takePhoto = useCallback(() => {
        if (videoRef.current) {
            const canvas = document.createElement('canvas');
            const video = videoRef.current;
            
            const maxWidth = 800;
            const scale = maxWidth / video.videoWidth;
            canvas.width = maxWidth;
            canvas.height = video.videoHeight * scale;

            const context = canvas.getContext('2d');
            if (context) {
                context.drawImage(video, 0, 0, canvas.width, canvas.height);
                const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
                setPhoto(dataUrl);
            }
        }
    }, [videoRef]);

    const clearPhoto = () => {
        setPhoto(null);
    };

    const stopStream = useCallback(() => {
        if (streamRef.current) {
            streamRef.current.getTracks().forEach(track => track.stop());
            streamRef.current = null;
        }
        if (videoRef.current) {
            videoRef.current.srcObject = null;
        }
    }, []);

    return { videoRef, takePhoto, photo, clearPhoto, stopStream, getCameraPermission, streamRef };
}

    