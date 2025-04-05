import jsQR from 'jsqr';

const video = document.getElementById('video');
const canvasElement = document.getElementById('canvas');
const canvas = canvasElement.getContext('2d');
const loadingMessage = document.getElementById('loadingMessage');
const outputContainer = document.getElementById('output');
const outputMessage = document.getElementById('outputMessage');
const outputData = document.getElementById('outputData');
const scanButton = document.getElementById('scanButton');

let scanning = false;
let stream = null; // To keep track of the camera stream

function drawLine(begin, end, color) {
    canvas.beginPath();
    canvas.moveTo(begin.x, begin.y);
    canvas.lineTo(end.x, end.y);
    canvas.lineWidth = 4;
    canvas.strokeStyle = color;
    canvas.stroke();
}

function startScanning() {
    scanning = true;
    scanButton.disabled = true; // Disable button while scanning

    // Use facingMode: environment to attempt to get the rear camera on mobile
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        .then(function(s) { // Renamed 'stream' to 's' to avoid conflict
            stream = s; // Store the stream
            video.srcObject = stream;
            video.setAttribute('playsinline', true); // Required to tell iOS safari we don't want fullscreen
            video.play();
            requestAnimationFrame(tick);
        })
        .catch(function(err) {
            console.error("Error accessing camera: ", err);
            loadingMessage.innerText = "Could not access camera. Please ensure permissions are granted.";
            scanButton.disabled = false; // Re-enable button on error
            scanning = false;
        });
}

function stopScanning() {
    scanning = false;
    if (stream) {
        stream.getTracks().forEach(track => track.stop()); // Stop all tracks
        video.srcObject = null; // Release the video source
    }
    loadingMessage.style.display = 'block'; // Show loading message again
    loadingMessage.innerText = 'Click "Scan QR Code" to start';
    outputMessage.innerText = 'No QR code detected.';
    outputData.innerText = '';
    scanButton.disabled = false; // Re-enable button
    canvas.clearRect(0, 0, canvasElement.width, canvasElement.height); // Clear canvas
    video.style.display = 'none'; // Hide video element when stopped
}


function tick() {
    if (!scanning) return; // Stop ticking if scanning is false

    loadingMessage.innerText = '⌛ Loading video...';
    if (video.readyState === video.HAVE_ENOUGH_DATA) {
        loadingMessage.style.display = 'none';
        video.style.display = 'block'; // Show video once ready

        canvasElement.height = video.videoHeight;
        canvasElement.width = video.videoWidth;
        canvas.drawImage(video, 0, 0, canvasElement.width, canvasElement.height);
        const imageData = canvas.getImageData(0, 0, canvasElement.width, canvasElement.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: 'dontInvert',
        });

        if (code) {
            drawLine(code.location.topLeftCorner, code.location.topRightCorner, '#FF3B58');
            drawLine(code.location.topRightCorner, code.location.bottomRightCorner, '#FF3B58');
            drawLine(code.location.bottomRightCorner, code.location.bottomLeftCorner, '#FF3B58');
            drawLine(code.location.bottomLeftCorner, code.location.topLeftCorner, '#FF3B58');
            outputMessage.innerText = '✅ QR Code Detected!';
            outputData.innerText = code.data;

            // Optional: Stop scanning after finding a code
            // stopScanning();
            // Or automatically open the link if it's a URL
            if (isValidUrl(code.data)) {
                 try {
                    window.open(code.data, '_blank').focus();
                 } catch (e) {
                    console.warn("Could not open link automatically", e);
                    // Fallback or provide a button to open link
                    outputData.innerHTML = `<a href="${code.data}" target="_blank">${code.data}</a>`;
                 }
                 // Stop scanning after opening link
                 stopScanning();
            }


        } else {
            outputMessage.innerText = 'Scanning... Point camera at a QR code.';
            outputData.innerText = '';
        }
    }
    requestAnimationFrame(tick);
}

function isValidUrl(string) {
  try {
    new URL(string);
    return true;
  } catch (_) {
    return false;
  }
}


// Initial state setup
loadingMessage.innerText = 'Click "Scan QR Code" to start';
video.style.display = 'none'; // Hide video initially

scanButton.addEventListener('click', () => {
    if (!scanning) {
        startScanning();
    } else {
        stopScanning();
        scanButton.innerText = "Scan QR Code"; // Reset button text
    }
});

// Handle visibility change to stop camera when tab is not active
document.addEventListener("visibilitychange", () => {
  if (document.hidden && scanning) {
    stopScanning();
    scanButton.innerText = "Scan QR Code"; // Reset button text
     console.log("Tab hidden, stopping scanner.");
  }
});
`````` index.html
<!DOCTYPE html>
<html>
<head>
    <title>QR Code Scanner</title>
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <link rel="stylesheet" href="style.css">
</head>
<body>
    <div id="container">
        <h1>QR Code Scanner</h1>
        <div id="videoContainer">
             <div id="loadingMessage">Loading video... <br/>Please grant camera permission.</div>
            <video id="video" playsinline></video>
            <!-- Canvas for drawing detected QR code bounds (optional display) -->
            <canvas id="overlayCanvas"></canvas>
        </div>
        <!-- Hidden canvas for processing frames -->
        <canvas id="processingCanvas" style="display: none;"></canvas>
        <div id="output">
            <div id="outputMessage">Click "Scan QR Code" to start</div>
            <div id="outputData"></div>
        </div>
         <button id="scanButton">Scan QR Code</button>
         <button id="stopButton" style="display: none;">Stop Scanner</button>
    </div>

    <script type="importmap">
    {
      "imports": {
        "jsqr": "https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js"
      }
    }
    </script>
    <script type="module" src="script.js"></script>
</body>
</html>

import jsQR from 'jsqr';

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
            outputMessage.textContent = `Error: ${err.name}. Please grant permission and reload.`;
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
    if (!stream || video.readyState !== video.HAVE_ENOUGH_DATA) {
        animationFrameId = requestAnimationFrame(tick); // Keep trying if video not ready
        return;
    }

    const now = performance.now();
    if (now - lastScanTime > scanInterval) {
        lastScanTime = now;

        // Draw video frame to hidden canvas for processing
        processingCtx.drawImage(video, 0, 0, processingCanvasElement.width, processingCanvasElement.height);
        try {
            const imageData = processingCtx.getImageData(0, 0, processingCanvasElement.width, processingCanvasElement.height);
            const code = jsQR(imageData.data, imageData.width, imageData.height, {
                inversionAttempts: 'dontInvert',
            });

            if (code) {
                drawRectAroundQR(code.location); // Draw rectangle on overlay canvas
                outputMessage.textContent = 'QR Code Detected!';
                outputMessage.className = 'found';

                // Check if data is a URL and make it clickable
                if (isValidUrl(code.data)) {
                     outputData.innerHTML = `<a href="${code.data}" target="_blank" rel="noopener noreferrer">${code.data}</a>`;
                     // Optional: Automatically try to open the link
                     // try { window.open(code.data, '_blank').focus(); } catch (e) { console.warn("Could not open link automatically", e); }
                } else {
                    outputData.textContent = code.data;
                }

                // Optional: Stop scanning automatically after finding a code
                // stopScanning();
                // return; // Exit the loop if stopped

            } else {
                 // Clear the overlay if no code is found in this frame
                 overlayCtx.clearRect(0, 0, overlayCanvasElement.width, overlayCanvasElement.height);
                 // Keep the 'Scanning...' message if no code was *just* found
                 if (outputMessage.className !== 'found') {
                    outputMessage.textContent = 'Scanning...';
                    outputMessage.className = 'scanning';
                 }
            }
        } catch (err) {
             console.error("Error during QR code processing:", err);
             // Don't stop scanning, but maybe log error briefly
             // outputMessage.textContent = 'Error during scan.';
             // outputMessage.className = '';
        }
    }

    // Continue the loop
    animationFrameId = requestAnimationFrame(tick);
}

function isValidUrl(string) {
  // Basic check for http/https protocols
  return string.startsWith('http://') || string.startsWith('https://');
  // Or a more robust check:
  /* try {
    new URL(string);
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

