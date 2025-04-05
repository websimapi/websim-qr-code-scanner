import { jsQR } from 'jsqr';

const video = document.getElementById('video');
const overlayCanvasElement = document.getElementById('overlayCanvas');
const overlayCtx = overlayCanvasElement.getContext('2d');
const processingCanvasElement = document.getElementById('processingCanvas'); // Hidden canvas for processing
const processingCtx = processingCanvasElement.getContext('2d');
const loadingMessage = document.getElementById('loadingMessage');
const outputContainer = document.getElementById('output');
const outputMessage = document.getElementById('outputMessage');
const outputData = document.getElementById('outputData');
const scanButton = document.getElementById('scanButton');
const stopButton = document.getElementById('stopButton');

let stream = null;
let animationFrameId = null;
let lastScanTime = 0;
const scanInterval = 100; // Milliseconds between scans

function drawLine(begin, end, color) {
    overlayCtx.beginPath();
    overlayCtx.moveTo(begin.x, begin.y);
    overlayCtx.lineTo(end.x, end.y);
    overlayCtx.lineWidth = 4;
    overlayCtx.strokeStyle = color;
    overlayCtx.stroke();
}

function drawRectAroundQR(location) {
    // Clear previous drawings first
    overlayCtx.clearRect(0, 0, overlayCanvasElement.width, overlayCanvasElement.height);

    // Set line style
    overlayCtx.lineWidth = 5; // Thicker line
    overlayCtx.strokeStyle = '#2ecc71'; // Green color

    // Draw the bounding box
    overlayCtx.beginPath();
    overlayCtx.moveTo(location.topLeftCorner.x, location.topLeftCorner.y);
    overlayCtx.lineTo(location.topRightCorner.x, location.topRightCorner.y);
    overlayCtx.lineTo(location.bottomRightCorner.x, location.bottomRightCorner.y);
    overlayCtx.lineTo(location.bottomLeftCorner.x, location.bottomLeftCorner.y);
    overlayCtx.closePath();
    overlayCtx.stroke();
}


function startScanning() {
    scanButton.disabled = true;
    stopButton.style.display = 'inline-block';
    outputMessage.textContent = 'Requesting camera access...';
    outputMessage.className = 'scanning'; // Set class for styling
    outputData.textContent = '';
    loadingMessage.style.display = 'block'; // Show loading message

     // Prefer back camera
    const constraints = {
        video: {
            facingMode: 'environment',
            width: { ideal: 1280 }, // Request higher resolution if possible
            height: { ideal: 720 }
        },
        audio: false
    };

    navigator.mediaDevices.getUserMedia(constraints)
        .then(function(cameraStream) {
            stream = cameraStream;
            video.srcObject = stream;
            video.setAttribute('playsinline', true); // Required for iOS Safari

            video.onloadedmetadata = () => {
                 video.play().then(() => {
                    loadingMessage.style.display = 'none';
                    // Match canvas dimensions to the video dimensions once loaded
                    overlayCanvasElement.height = video.videoHeight;
                    overlayCanvasElement.width = video.videoWidth;
                    processingCanvasElement.height = video.videoHeight;
                    processingCanvasElement.width = video.videoWidth;
                    outputMessage.textContent = 'Scanning...';
                    outputMessage.className = 'scanning';
                    tick(); // Start the scanning loop
                 }).catch(playError => {
                    console.error("Error trying to play video:", playError);
                    outputMessage.textContent = 'Error starting video stream.';
                    outputMessage.className = '';
                    stopScanning(); // Clean up on play error
                 });
            };
        })
        .catch(function(err) {
            console.error("Error accessing camera: ", err);
            loadingMessage.style.display = 'none';
            // Provide more user-friendly error messages
            if (err.name === 'NotAllowedError') {
                 outputMessage.textContent = 'Camera permission denied. Please allow camera access in your browser settings.';
            } else if (err.name === 'NotFoundError') {
                 outputMessage.textContent = 'No camera found. Please ensure a camera is connected and enabled.';
            } else {
                 outputMessage.textContent = `Error accessing camera: ${err.name}. Please grant permission and reload.`;
            }
            outputMessage.className = ''; // Reset class
            scanButton.disabled = false;
            stopButton.style.display = 'none';
        });
}

function stopScanning() {
    if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
        animationFrameId = null;
    }
    if (stream) {
        stream.getTracks().forEach(track => track.stop());
        video.srcObject = null;
        stream = null; // Clear the stream reference
    }
    // Clear canvas
    overlayCtx.clearRect(0, 0, overlayCanvasElement.width, overlayCanvasElement.height);
    processingCtx.clearRect(0, 0, processingCanvasElement.width, processingCanvasElement.height);

    // Reset UI elements
    outputMessage.textContent = 'Scanner stopped.';
    outputMessage.className = ''; // Reset class
    scanButton.disabled = false;
    stopButton.style.display = 'none';
    loadingMessage.style.display = 'none'; // Hide loading message
     // Optionally clear the last result or keep it displayed
    // outputData.textContent = '';
}


function tick() {
    if (!stream || video.readyState !== video.HAVE_ENOUGH_DATA || video.paused || video.ended) {
        // If streaming issues occur, request the next frame but don't process
        // This prevents errors if the stream stops unexpectedly
        animationFrameId = requestAnimationFrame(tick);
        return;
    }

    const now = performance.now();
    if (now - lastScanTime > scanInterval) {
        lastScanTime = now;

        // Ensure canvas dimensions match video in case of orientation change etc.
        if (overlayCanvasElement.width !== video.videoWidth || overlayCanvasElement.height !== video.videoHeight) {
            overlayCanvasElement.height = video.videoHeight;
            overlayCanvasElement.width = video.videoWidth;
            processingCanvasElement.height = video.videoHeight;
            processingCanvasElement.width = video.videoWidth;
        }

        // Draw video frame to hidden canvas for processing
        processingCtx.drawImage(video, 0, 0, processingCanvasElement.width, processingCanvasElement.height);
        try {
            const imageData = processingCtx.getImageData(0, 0, processingCanvasElement.width, processingCanvasElement.height);
            const code = jsQR(imageData.data, imageData.width, imageData.height, {
                inversionAttempts: 'dontInvert',
            });

            if (code && code.data) { // Check if code and code.data are valid
                drawRectAroundQR(code.location); // Draw rectangle on overlay canvas
                outputMessage.textContent = 'QR Code Detected!';
                outputMessage.className = 'found';

                // Avoid updating DOM if the data hasn't changed
                if (outputData.dataset.lastValue !== code.data) {
                    // Check if data is a URL and make it clickable
                    if (isValidUrl(code.data)) {
                         outputData.innerHTML = `<a href="${code.data}" target="_blank" rel="noopener noreferrer">${code.data}</a>`;
                         // Optional: Automatically try to open the link (use with caution, can be annoying)
                         // try { window.open(code.data, '_blank').focus(); } catch (e) { console.warn("Could not open link automatically", e); }
                    } else {
                        outputData.textContent = code.data;
                    }
                    outputData.dataset.lastValue = code.data; // Store the last value
                }

                // Optional: Stop scanning automatically after finding a code
                // stopScanning();
                // return; // Exit the loop if stopped

            } else {
                 // Clear the overlay if no code is found in this frame
                 overlayCtx.clearRect(0, 0, overlayCanvasElement.width, overlayCanvasElement.height);
                 // Keep the 'Scanning...' message if no code was *just* found
                 // and reset the detected value marker
                 if (outputMessage.className !== 'found') {
                    outputMessage.textContent = 'Scanning...';
                    outputMessage.className = 'scanning';
                 }
                 // Reset last detected value if nothing is found now
                 // This prevents the old value sticking if the QR code disappears
                 // outputData.dataset.lastValue = '';
                 // outputData.textContent = ''; // Or clear the display
            }
        } catch (err) {
             console.error("Error during QR code processing:", err);
             // Avoid spamming console; maybe show a temporary UI error
             // outputMessage.textContent = 'Error during scan processing.';
             // outputMessage.className = '';
             // Clear overlay on error too
             overlayCtx.clearRect(0, 0, overlayCanvasElement.width, overlayCanvasElement.height);
        }
    }

    // Continue the loop only if the stream is active
    if (stream) {
        animationFrameId = requestAnimationFrame(tick);
    }
}

function isValidUrl(string) {
  // Basic check for common protocols
  return /^(https?:\/\/|ftp:\/\/|mailto:)/i.test(string);
  // A more robust check using the URL constructor:
  /* try {
    const url = new URL(string);
    // Optionally restrict protocols
    // return ['http:', 'https:'].includes(url.protocol);
    return true;
  } catch (_) {
    return false;
  } */
}


// --- Event Listeners ---
scanButton.addEventListener('click', startScanning);
stopButton.addEventListener('click', stopScanning);

// Stop camera when tab becomes hidden
document.addEventListener("visibilitychange", () => {
  if (document.hidden && stream) {
    console.log("Tab hidden, stopping scanner.");
    stopScanning();
  }
});

// Initial setup
outputMessage.textContent = 'Click "Scan QR Code" to start';
outputMessage.className = '';
loadingMessage.style.display = 'none'; // Ensure loading message is hidden initially