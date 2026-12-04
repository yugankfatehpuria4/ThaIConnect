# MINOR → MAJOR report: exact LaTeX changes

These changes turn `Minor.tex` into `Major.tex`. They are listed in the order they appear in the file.

## How to use this

- **Each change has three parts:**
  - **Where:** the part of the report it is in.
  - **FIND:** the exact text to search for in your `.tex` file. In Overleaf, use Ctrl/Cmd + F and paste the first line.
  - **REPLACE WITH:** the text that replaces it.
- **The FIND blocks were checked by a script.** Every one appears exactly once in `Minor.tex`, and applying all of them in order produces `Major.tex`.
- **If your Overleaf copy differs slightly** (for example a line break in another place), search for a few words from the FIND block instead of the whole block.
- **Lines starting with `% TODO`** mark things only you can supply: screenshots, diagrams, the submission date, or measurements on real phones.
- **Missing images don't stop the build.** Change C01 makes LaTeX draw a labelled box for any image file that doesn't exist yet. Add the image with that file name and the box is replaced by it.

**Where the new numbers come from**
- **ML scores:** the saved models, scored on the same 80/20 split (random seed 42) that `backend/ml-data/train_models.py` uses.
- **Test counts:** the project's own test runs.

---

## C01 · Preamble: placeholder box for images not added yet
**Where:** top of the file, the `\graphicspath` line

**FIND:**
```latex
\graphicspath{{./}}
```
**REPLACE WITH:**
```latex
\graphicspath{{./}}

% Draw a labelled box for any image file that is not added yet, instead of
% stopping the build. Once every image exists this has no effect.
\let\oldincludegraphics\includegraphics
\renewcommand{\includegraphics}[2][]{%
  \IfFileExists{#2}{\oldincludegraphics[#1]{#2}}{%
    \fbox{\parbox[c][3cm][c]{0.85\linewidth}{\centering\footnotesize Image to add:\\[2pt]\texttt{\detokenize{#2}}}}}}
```

## C02 · Title page: subtitle and "major project"
**Where:** title page

**FIND:**
```latex
{\large\bfseries AI-Powered Real-Time Blood Donation \& Patient Support Platform}

\vspace{0.6cm}
{\large\itshape
A project submitted for partial fulfillment of the\\
```
**REPLACE WITH:**
```latex
{\large\bfseries AI-Powered Real-Time Blood Donation \& Patient Support Platform}\\[4pt]
{\normalsize\bfseries Cross-Platform Web and Mobile Application}

\vspace{0.6cm}
{\large\itshape
A major project submitted for partial fulfillment of the\\
```

## C03 · Title page: date
**Where:** title page, bottom

**FIND:**
```latex
{\normalsize April 2026}
```
**REPLACE WITH:**
```latex
{\normalsize April 2027} % TODO: put the real submission month and year
```

## C04 · Certificate: "major project" and author names
**Where:** Certificate page

**FIND:**
```latex
This is to certify that the project entitled \textbf{``ThalAI Connect: AI-Powered Real-Time Blood
Donation \& Patient Support Platform''} has been successfully carried out by \textbf{Yugank Fatehpuria,Aryan Rana}
```
**REPLACE WITH:**
```latex
This is to certify that the major project entitled \textbf{``ThalAI Connect: AI-Powered Real-Time Blood
Donation \& Patient Support Platform''} has been successfully carried out by \textbf{Yugank Fatehpuria and Aryan Rana}
```

## C05 · Self Declaration: two authors, fixed grammar
**Where:** Self Declaration, first paragraph

**FIND:**
```latex
I hereby declare that the work presented in this project titled \textbf{``ThalAI Connect:
AI-Powered Real-Time Blood Donation \& Patient Support Platform''} is original and carried out
by me.I have adhered to fitting ethical guidelines in the production of this project and have acknowledged duly all information sources.
```
**REPLACE WITH:**
```latex
We hereby declare that the work presented in this major project titled \textbf{``ThalAI Connect:
AI-Powered Real-Time Blood Donation \& Patient Support Platform''} is original and has been carried
out by us. We have followed appropriate ethical guidelines in preparing this project and have duly
acknowledged all sources of information.
```

## C06 · Self Declaration: names
**Where:** Self Declaration, signature

**FIND:**
```latex
\noindent
(Yugank Fatehpuria,Aryan Rana)\\
```
**REPLACE WITH:**
```latex
\noindent
(Yugank Fatehpuria and Aryan Rana)\\
```

## C07 · Acknowledgments: "we" voice, no "his/her", mobile work
**Where:** Acknowledgments, all five paragraphs

**FIND:**
```latex
I express my sincere gratitude to my supervisor, \textbf{Dr. B.S. Bhati}, for his/her valuable
guidance, continuous support, and encouragement throughout the completion of this project.
His/Her expertise in the field of full-stack web development and artificial intelligence greatly
contributed to the successful execution of this work.

I am also thankful to the Department of Computer Science and Engineering, IIIT Sonepat, for
providing the necessary resources, infrastructure, and academic environment to carry out this
project.

I would like to acknowledge the Blood Warriors organization for publicly highlighting the challenges
faced by thalassemia patients across India, which served as the foundational inspiration for this
project.

I thank my classmates and friends for their collaborative brainstorming sessions and moral support
during the challenging phases of development and debugging.

Finally, my heartfelt gratitude goes to my parents and family for their unwavering belief, endless
patience, and unconditional support throughout my academic journey. This project has taught me
resilience, problem-solving, and the immense value of technology in transforming lives.
```
**REPLACE WITH:**
```latex
We express our sincere gratitude to our supervisor, \textbf{Dr. B.S. Bhati}, for the valuable
guidance, continuous support, and encouragement we received throughout this project --- from the
web platform built in our minor project to the mobile application completed in this major project.
Dr.\ Bhati's expertise in full-stack development and artificial intelligence contributed greatly to
the successful completion of this work.

We are also thankful to the Department of Computer Science and Engineering, IIIT Sonepat, for
providing the resources, infrastructure, and academic environment needed to carry out this project.

We would like to acknowledge the Blood Warriors organization for publicly highlighting the challenges
faced by thalassemia patients across India, which served as the foundational inspiration for this
project.

We thank our classmates and friends for their brainstorming sessions and moral support during the
challenging phases of development, testing, and debugging.

Finally, our heartfelt gratitude goes to our parents and families for their unwavering belief,
patience, and support throughout our academic journey. This project has taught us resilience,
problem-solving, and the immense value of technology in transforming lives.
```

## C08 · Acknowledgments: names and e-mail line
**Where:** Acknowledgments, signature

**FIND:**
```latex
\noindent (Yugank Fatehpuria,Aryan Rana)\\
Roll No: 12311058, 12311059\\
Email:yugankfatehpuria12311058@iiitsonepat.ac.in,aryanranabcs12311059@iiitsonepat.ac.in
```
**REPLACE WITH:**
```latex
\noindent (Yugank Fatehpuria and Aryan Rana)\\
Roll No: 12311058, 12311059\\
Email: yugankfatehpuria12311058@iiitsonepat.ac.in,\\
\phantom{Email: }aryanranabcs12311059@iiitsonepat.ac.in
```

## C09 · Abstract and keywords: full rewrite
**Where:** Abstract (the old one had garbled text such as "Next. Js", "Socket, and iO", "GPT-3")

**FIND:**
```latex
Donors and patients in india still struggle with thalassemia, which impacts over 100,000 individuals relying heavily on regular transfusions. Without a central hub, connections are scattered - manual updates take the place of real action, costs stay high, and no one can easily talk to others about care plans.

Instant alerts appear in a single feed where both doctors and volunteers see urgent signs, early warnings about health shifts, and bot-led answers to common questions. The setup works across roles - from nurses to local helpers, with a clean layout focused on user needs.

Microservices keep everything running smoothly, frontend uses Next. Js 15 and tailwind CSS v4; backend handles requests by Node, js, Express. Also, js, and TypeScript, pulling data from MongoDB. Live notifications come through Socket, and iO although Python-powered Flask models run XGBoost forecasts for hemoglobin drops or anemia risks. A GPT-3 model steps in during tricky patient conversations, guiding through five quick response stages.

Real-time interaction built into the app proves tech helps solve actual problems in clinics. At least in theory, newer features might include scanning lab reports with OCR, sending updates using Twilio SMS, and matching donors using nearby location info.

\vspace{0.8cm}
\noindent\textbf{Keywords:} Thalassemia, Blood Donation Platform, Real-Time SOS, XGBoost,
Next.js, Node.js, Socket.io, Machine Learning, Full-Stack Development
```
**REPLACE WITH:**
```latex
Thalassemia is one of the most common inherited blood disorders in India, and patients with
thalassemia major need a blood transfusion every two to four weeks for life. Finding a compatible
donor in time still depends on phone calls, social media posts and WhatsApp groups, and patients
have no simple way to keep track of their blood reports and transfusion schedule.

ThalAI Connect is a real-time blood donation and patient support platform that brings patients,
donors and administrators together. A patient raises an emergency SOS with one tap. The system
finds available donors with a compatible blood group within 15~km (widening to 50~km if nobody is
that close), leaves out anyone who donated in the last 90 days, ranks the rest, and alerts them
instantly. The first donor to accept is locked in atomically, and the patient immediately receives
that donor's name and phone number.

In the minor project the platform was a web application. In this major project it has been extended
into a cross-platform system: a React Native (Expo) mobile application for Android and iOS now shares
one backend and one set of type definitions with the Next.js~16 website. Donors are reached even when
the app is closed, through phone push notifications, e-mail and SMS, and every delivery attempt is
logged. Live GPS location, OpenStreetMap-based maps and route guidance help a donor reach the patient.
Sign-in now uses server-side sessions that can be revoked, with account lockout and role checks that
are tested on every API route.

A Python/Flask service runs four XGBoost models on complete blood count (CBC) values: anemia
detection, anemia type (test accuracy 0.988), hemoglobin estimation (test $R^2$ 0.937) and a
thalassemia screen that refers patients for confirmatory HPLC testing (sensitivity 0.80, specificity
0.81). An AI assistant answers common thalassemia questions and keeps working even when no external
language-model service is available. The backend is covered by 151 automated tests, and the mobile
application was tested on a real Android phone.

\vspace{0.8cm}
\noindent\textbf{Keywords:} Thalassemia, Blood Donation, Real-Time SOS, Mobile Application,
React Native, Expo, Push Notifications, Geolocation, XGBoost, Next.js, Node.js, Socket.io,
Machine Learning
```

## C10 · List of Abbreviations: add the new terms, remove RAG
**Where:** List of Abbreviations, the whole table

**FIND:**
```latex
\begin{tabular}{ll}
\textbf{Abbreviation} & \textbf{Full Form} \\[6pt]
AI         & Artificial Intelligence \\
API        & Application Programming Interface \\
CBC        & Complete Blood Count \\
CSS        & Cascading Style Sheets \\
EDA        & Event-Driven Architecture \\
GPT        & Generative Pre-trained Transformer \\
Hb         & Hemoglobin \\
HTTP       & HyperText Transfer Protocol \\
JWT        & JSON Web Token \\
MCH        & Mean Corpuscular Hemoglobin \\
MCHC       & Mean Corpuscular Hemoglobin Concentration \\
MCV        & Mean Corpuscular Volume \\
ML         & Machine Learning \\
NLP        & Natural Language Processing \\
NoSQL      & Non-Relational Database (Not Only SQL) \\
ODM        & Object Document Mapper \\
PCV        & Packed Cell Volume \\
RBAC       & Role-Based Access Control \\
RAG        & Retrieval-Augmented Generation \\
RBC        & Red Blood Cell \\
RDW        & Red Cell Distribution Width \\
REST       & Representational State Transfer \\
SOS        & Emergency Alert / Save Our Souls \\
TypeScript & Typed superset of JavaScript \\
UI/UX      & User Interface / User Experience \\
XGBoost    & eXtreme Gradient Boosting \\
\end{tabular}
```
**REPLACE WITH:**
```latex
\begingroup\singlespacing\renewcommand{\arraystretch}{0.9} % tighter rows so the list fits on one page
\begin{tabular}{ll}
\textbf{Abbreviation} & \textbf{Full Form} \\[6pt]
AI         & Artificial Intelligence \\
API        & Application Programming Interface \\
APNs       & Apple Push Notification service \\
CBC        & Complete Blood Count \\
CDN        & Content Delivery Network \\
CORS       & Cross-Origin Resource Sharing \\
CSS        & Cascading Style Sheets \\
EDA        & Event-Driven Architecture \\
FCM        & Firebase Cloud Messaging \\
GPS        & Global Positioning System \\
GPT        & Generative Pre-trained Transformer \\
Hb         & Hemoglobin \\
HPLC       & High-Performance Liquid Chromatography \\
HTTP       & HyperText Transfer Protocol \\
JSON       & JavaScript Object Notation \\
JWT        & JSON Web Token \\
LLM        & Large Language Model \\
MAE        & Mean Absolute Error \\
MCH        & Mean Corpuscular Hemoglobin \\
MCHC       & Mean Corpuscular Hemoglobin Concentration \\
MCV        & Mean Corpuscular Volume \\
ML         & Machine Learning \\
NLP        & Natural Language Processing \\
NoSQL      & Non-Relational Database (Not Only SQL) \\
ODM        & Object Document Mapper \\
OSM        & OpenStreetMap \\
OSRM       & Open Source Routing Machine \\
PCV        & Packed Cell Volume \\
RBAC       & Role-Based Access Control \\
RBC        & Red Blood Cell \\
RDW        & Red Cell Distribution Width \\
REST       & Representational State Transfer \\
RMSE       & Root Mean Squared Error \\
RN         & React Native \\
SDK        & Software Development Kit \\
SMS        & Short Message Service \\
SOS        & Emergency Alert / Save Our Souls \\
SRI        & Subresource Integrity \\
TLC        & Total Leukocyte Count \\
TypeScript & Typed superset of JavaScript \\
UI/UX      & User Interface / User Experience \\
XGBoost    & eXtreme Gradient Boosting \\
\end{tabular}
\endgroup
```

## C11 · List of Figures: table-of-contents level
**Where:** after `\listoffigures` (it was added as a *section* while List of Tables is a *chapter*)

**FIND:**
```latex
\addcontentsline{toc}{section}{List of Figures}
```
**REPLACE WITH:**
```latex
\addcontentsline{toc}{chapter}{List of Figures}
```

## C12 · 1.1 Introduction: correct figures, mobile
**Where:** Chapter 1, Introduction, all three paragraphs.
The old text said "over 300 patients", "up to 30 children", and transfusion "every 2 to 4 hours". All three are wrong.

**FIND:**
```latex
Blood disorders represent one of the most pressing yet important topics in the Indian healthcare system. Among them, Thalassemia — a genetic variant characterized by deficient hemoglobin the — stands out for its scale and the chronic with it places on patients, families, and the infrastructure. India is home to the world’s largest thalassemia-affected population, with over 300 patients currently living with the condition and approximately up to 30 children born with Thalassemia Major each year.

Patients with Thalassemia Major depend on lifelong, regular blood supply — typically every 2 to 4 hours — to maintain hemoglobin content above a clinically safe threshold. Beyond transfusions, patients require iron reduction with, regular specialist monitoring, and general psychosocial support. Yet the natural ecosystem fails these patients on an every front.

This project, ThalAI Connect, is a reaction to this systemic failure. It is a full-stack, AI-augmented web platform that supports modern software in — real-time communication, machine intelligence, and conversational AI — to achieve a centralized, data-driven, and humane solution for protecting the thalassemia support ecosystem.
```
**REPLACE WITH:**
```latex
Blood disorders are among the most pressing problems in the Indian healthcare system. Among them,
thalassemia --- an inherited disorder in which the body makes too little hemoglobin --- stands out
for its scale and for the lifelong burden it places on patients, families, and the health system.
India has the largest number of children with thalassemia major in the world: an estimated 1 to 1.5
lakh patients live with the condition, and about 10,000 to 15,000 more are born with it every year.
% TODO: add a source for these figures (for example the National Health Mission thalassemia guidelines)

Patients with thalassemia major need a blood transfusion every two to four weeks for life to keep
their hemoglobin above a safe level~\cite{tif2023}. Beyond transfusions, they need iron chelation
therapy, regular specialist check-ups, and psychosocial support. Yet the system around them often
fails them on every one of these fronts.

This project, ThalAI Connect, is a response to that gap. It began in our minor project as a
full-stack, AI-assisted web platform for real-time communication, machine-learning health predictions,
and conversational support. In this major project it has been extended into a cross-platform system:
a mobile application for Android and iOS now works alongside the website on a single shared backend,
so that patients and donors can be reached on the device they always carry.
```

## C13 · 1.2 Problem Statement: fixed wording + one new problem
**Where:** Chapter 1, Problem Statement, the whole list

**FIND:**
```latex
    \item \textbf{Critical Supply-Demand Mismatch}: Patients in urgent care of blood transfusions are left to manually post appeals on social network, WhatsApp online, or rely on personal networks. There exists no dedicated, real-time system that can match a patient’s emergency service with a compatible, unknown donor.
    \vspace{0.5cm}
    \item \textbf{Reactive Healthcare Management}: Patients typically have transfusions after experiencing severe symptoms such as extreme fatigue, nausea, or fainting. There is no proactive monitoring tool that can predict — impacts on a patient’s blood parameters — when their hemoglobin concentration will be below a safe threshold, enabling timely pre-emptive action.
    \item \textbf{Fragmented and Uncoordinated Communication}: Patients, donors, hospital staff, and technical services operate in silos. There is no unified platform where a physician can trigger an emergency, a donor can appear, and an administrator can oversee the entire spectrum of blood donor events.
    \item \textbf{Lack of Public Awareness and Donor Retention}: Most blood recipients do not receive any feedback about the extent of their donation. This absence of acknowledgment significantly reduced repeat donation without, shrinking the available donor pool over time.
    \item \textbf{High Treatment Cost and Accessibility Barriers}: Patients from low-income backgrounds often lack sources of government financial, reimbursement options, or nearby thalassemia treatment centers, further increased their vulnerability.
```
**REPLACE WITH:**
```latex
    \item \textbf{Critical Supply--Demand Mismatch}: Patients who urgently need blood have to post appeals on social media and WhatsApp groups or rely on personal contacts. There is no dedicated real-time system that matches a patient's emergency with a compatible donor they do not already know.
    \item \textbf{Reactive Healthcare Management}: Patients often seek a transfusion only after severe symptoms such as extreme fatigue, breathlessness, or fainting. There is no simple tool that reads their blood report values and warns them early, so that they can act before their hemoglobin falls to a dangerous level.
    \item \textbf{Fragmented and Uncoordinated Communication}: Patients, donors, hospital staff, and support services work in silos. There is no single platform where a patient can raise an emergency, a donor can respond, and an administrator can oversee every request.
    \item \textbf{Poor Donor Retention}: Donors rarely hear what their donation achieved. Without this acknowledgement, fewer donors give again, and the pool of available donors shrinks over time.
    \item \textbf{High Treatment Cost and Accessibility Barriers}: Patients from low-income families often lack financial support, reimbursement options, or a treatment centre nearby, which makes them even more vulnerable.
    \item \textbf{Desk-Bound, Online-Only Systems}: A web dashboard reaches only a donor who happens to have it open. In an emergency the right donor is usually away from a computer, so an alert must reach the donor's phone even when the app is closed, together with the patient's location and a route to it.
```

## C14 · 1.3 Motivation: fixed wording + why mobile
**Where:** Chapter 1, Motivation, both paragraphs

**FIND:**
```latex
The inspiration for ThalAI Connect arose mostly from witnessing the internal struggles of Thalassemia patients and their care. The Blood Warriors organization, which and India’s Blood Bridge initiative, has documented thousands of patients where some went without timely transfusions due to donor involvement — not because donors did not exist, but because no efficient donors needed to connect them at the right moment.

The emergence of powerful, accessible technology — include WebSocket-based fast communication, gradient boosting machine based models, and large language models — presents a unique model to bridge this issue through intelligent software engineering. The motivation was as: if technology can power real-time ride-sharing, food storage, and financial markets, it can equally power a system that saves time through smarter blood donor coordination.
```
**REPLACE WITH:**
```latex
The idea for ThalAI Connect came from seeing the everyday struggles of thalassemia patients and their
families. The Blood Warriors organization and its Blood Bridge initiative have highlighted many cases
in which patients went without a timely transfusion --- not because donors did not exist, but because
there was no efficient way to connect the right donor at the right moment~\cite{bloodwarriors}.

Modern technologies --- fast WebSocket communication, gradient-boosting models, and large language
models --- offer a practical way to close this gap. If technology can power real-time ride-sharing,
food delivery, and financial markets, it can also power a system that saves lives through smarter
blood donor coordination.

Our minor project showed that this works on the web. However, patients and donors use their phones
far more than a desktop browser, and a web page cannot alert a donor whose browser is closed. This
motivated the major project: to bring the platform to mobile devices, where push notifications, GPS
location, and maps make the SOS system faster and more reliable.
```

## C15 · 1.4 Project Objectives: corrected 1–6, new 7–11
**Where:** Chapter 1, Project Objectives: the opening sentence and the whole numbered list

**FIND:**
```latex
The primary aim of this project is to design, implement, and manage a full-stack web application that addresses the stated challenges through the following specific objectives:

\begin{enumerate}
    \item \textbf{Develop a Real-Time SOS Emergency Engine}:  To build a WebSocket-based system (using Socket.io) that requires patients to trigger one-click emergency blood requests and instantly contact all compatible, live donors through real-time push alerts on their dashboards.

    \item \textbf{Implement Intelligent Donor-Patient Matching}: To develop backend logic that filters donors based on blood bank compatibility, current availability status, and post-donation recovery windows, ensuring only eligible donations are notified for any given SOS.

    \item \textbf{Build Predictive Health Analytics using Machine Learning}: To train and integrate XGBoost-based models that accept CBC blood report abnormalities and predict a patient’s future hemoglobin profile status and anemia type classification, developing actionable clinical decision support.
    \item \textbf{Integrate a Conversational AI Health Assistant}: To install an OpenAI GPT-3.5-powered chatbot, built with contextual thalassemia knowledge, that can answer patient queries on diet, transfusion center, location, and platform usage.
    \item \textbf{Design Role-Based Multi-Dashboard Architecture}: To keep distinct, secure dashboards for three user roles — Patient, Donor, and Administrator — with appropriate access controls and support for each.
    \item \textbf{Promote Donor Retention through Gamification}: To build an achievement and badge system that recognizes donors for repeat and, acknowledging their contribution and creating an emotional feedback network that gets continued participation.
\end{enumerate}
```
**REPLACE WITH:**
```latex
The aim of this project is to design, build, and evaluate a full-stack web and mobile platform that
addresses these challenges. Objectives 1--6 were set in the minor project and have been carried forward
and improved; objectives 7--11 are new in this major project.

\begin{enumerate}
    \item \textbf{Real-Time SOS Emergency Engine}: To build a WebSocket-based system (Socket.io) that lets a patient raise an emergency blood request with one tap and instantly alerts every compatible donor who is online.

    \item \textbf{Intelligent Donor--Patient Matching}: To select donors by blood group compatibility, availability, and the 90-day gap required after a donation, so that only eligible donors are alerted, and to rank them by distance, availability, recency, and past response.

    \item \textbf{Predictive Health Analytics using Machine Learning}: To train and integrate XGBoost models that take complete blood count (CBC) values and detect anemia, classify its type, estimate hemoglobin, and screen for thalassemia traits, as decision support for the patient and doctor.
    \item \textbf{Conversational AI Health Assistant}: To provide a chatbot with thalassemia-specific knowledge that answers patient questions on diet, transfusions, chelation, and platform use, and that keeps answering even when no external AI service is available.
    \item \textbf{Role-Based Multi-Dashboard Architecture}: To provide distinct, secure dashboards for three user roles --- Patient, Donor, and Administrator --- each with its own access controls.
    \item \textbf{Donor Retention through Gamification}: To recognize repeat donors with impact points, badges, and a leaderboard, so that donors see the value of their contribution and keep participating.
    \item \textbf{Cross-Platform Mobile Application} \emph{(new)}: To build an Android and iOS application with React Native and Expo that shares the backend and type definitions with the website.
    \item \textbf{Alerts that Reach Offline Donors} \emph{(new)}: To reach donors whose app is closed through push notifications, e-mail, and SMS, to log every delivery attempt, and to escalate or expire unanswered requests automatically.
    \item \textbf{Location, Maps, and Routing} \emph{(new)}: To use live GPS location (with sensible fallbacks) to find donors nearby, to show patients and donors on an OpenStreetMap map, and to draw the route between them.
    \item \textbf{Secure Sessions and Access Control} \emph{(new)}: To use revocable server-side sessions, lock accounts after repeated failed logins, rate-limit sensitive endpoints, and verify the role rules of every API route with automated tests.
    \item \textbf{Emergency SOS without an Account} \emph{(new)}: To let anyone raise an SOS from the public page in an emergency, without registering first.
\end{enumerate}
```

## C16 · 2.1 Background: fixed sentence
**Where:** Chapter 2, first section, first sentence ("not related to" means the opposite of what was meant)

**FIND:**
```latex
The challenge of coordinating blood donation and patient protection is not related to the digital health space.
```
**REPLACE WITH:**
```latex
The challenge of coordinating blood donation and patient support is not new to the digital health space.
```

## C17 · 2.4 Machine Learning: missing space
**Where:** Chapter 2, Machine Learning in Healthcare

**FIND:**
```latex
such as CBC reports.Studies on hemoglobin prediction
```
**REPLACE WITH:**
```latex
such as CBC reports. Studies on hemoglobin prediction
```

## C18 · 2.5 Conversational AI + three new sections + Research Gap
**Where:** Chapter 2, from "Conversational AI in Patient Support" to the end of "Research Gap and Justification"

**FIND:**
```latex
\section{Conversational AI in Patient Support}

Large Language Models (LLMs), especially those from the GPT series, have shown immense capability in patient-related healthcare sectors. With the help of cleverly designed prompt structures, models like GPT-3. 5 and later versions can come up with correct, compassionate, and situation-aware answers to medical questions, refer patients to the right help, and spot the most dangerous cases that need quick response.

\section{Research Gap and Justification}

The literature review shows that although the various parts such as real-time alert systems, blood donation websites, health prediction models, and AI chatbots have been researched and implemented separately, there is no platform to date which combines all these features in one integrated and harmonious system that is especially designed for the community of thalassemia patients. ThalAI Connect addresses this issue by combining real-time emergency response, health monitoring of a preventive nature, and smart patient assistance all in one full-stack platform.
```
**REPLACE WITH:**
```latex
\section{Conversational AI in Patient Support}

Large Language Models (LLMs) have shown strong capability in patient-facing healthcare. With carefully
designed prompts they can give accurate, compassionate, and context-aware answers to medical questions,
direct patients to the right help, and recognize situations that need urgent care. Many providers now
offer these models through the same OpenAI-compatible interface~\cite{openai}, so an application can
switch between providers (for example OpenAI, Groq-hosted Llama models, or xAI) without changing its
code. Because such services can be unavailable or rate-limited, a medical assistant also needs a
dependable fallback that still gives safe, useful answers.

\section{Mobile Health and Cross-Platform Development}

Mobile health (mHealth) applications put care tools on the device a patient always carries. A mobile
app can be built natively for each platform (Kotlin for Android, Swift for iOS) or once with a
cross-platform framework such as React Native or Flutter. React Native~\cite{reactnative} renders real
native components from TypeScript code, and the Expo toolchain~\cite{expo} adds ready-made modules for
notifications, location, and secure storage. For a project whose website and backend are already
written in TypeScript, React Native allows the web app, the mobile app, and the server to share one
language and one set of type definitions, so all three agree on the shape of every request.

\section{Push Notification Systems}

A WebSocket only reaches a client that is open and connected. To reach a phone whose app is closed,
mobile platforms provide push services: Firebase Cloud Messaging (FCM) on Android and the Apple Push
Notification service (APNs) on iOS~\cite{fcm}. The Expo Push Service~\cite{expopush} sends to both
through a single API using a per-device push token. This is what makes an emergency alert reliable
on mobile: the alert is shown by the operating system even when the donor is not using the app.

\section{Geospatial Matching and Routing}

Finding the nearest donors is a geospatial query. MongoDB stores locations as GeoJSON points and answers
``nearest within a radius'' queries efficiently with a 2dsphere index~\cite{mongogeo}. For display,
OpenStreetMap~\cite{osm} provides free, openly licensed map data, and the Leaflet library~\cite{leaflet}
draws interactive maps in a browser or in a mobile WebView. The Open Source Routing Machine
(OSRM)~\cite{osrm2011} computes the shortest road route between two points on OpenStreetMap data,
which lets the platform show a donor how to reach the patient.

\section{Research Gap and Justification}

The review shows that real-time alert systems, blood donation websites, health prediction models,
AI chatbots, mobile push alerts, and map-based matching have each been studied and built separately.
However, no platform combines them in one system designed for the thalassemia community --- and in
particular, none brings real-time SOS, alerts that reach offline donors, location-based matching
with routing, and ML-based screening together on both the web and mobile. ThalAI Connect addresses
this gap by combining all of these in one cross-platform system with a single shared backend.
```

## C19 · 3.1 Overview + 3.2 High-Level Architecture
**Where:** Chapter 3, both sections.
The old text described 4 services and "live chatting of matched patients and donors". That chat was never built.

**FIND:**
```latex
ThalAI Connect has been conceived as a microservices system where each component is separated from others for scalable, modular, and independent deployment purposes. The whole system is divided into four main services: the Frontend Service, the Backend API Service, Real-Time Engine, and the AI Service. These services are dedicated to different functionality areas and communicate with each other through well-defined interfaces.

\section{High-Level Architecture}

The four core services are described below:

\begin{itemize}
    \item \textbf{Frontend Service (Next.js 15)}: An SSR (server side rendering) and CSR (client side reactive) web app with role-dedicated dashboards for Patient, Donor and Admin users. It employs HTTPS REST calls for Backend API communication and WebSocket for Real-Time Engine.
    \item \textbf{Backend API (Node.js / Express.js / TypeScript)}: The primary central part of the system. It is responsible for user authentication (JWT based), all data manipulation operations on MongoDB through Mongoose, SOS lifecycle management, donor matching logic, and the redirection of AI requests for inference to AI Service.
    \item \textbf{Real-Time Engine (Socket.io)}: It is a backend component that keeps the list of active WebSocket connections with clients. In addition to sending SOS alerts, it also communicates [clients'] real-time status and supports live chatting of matched patients and donors.
    \item \textbf{AI Service (Python / Flask)}: The microservice at this end hosts the XGBoost models trained for predicting hemoglobin at the same time it is the point of contact for the integration of OpenAI GPT-3. 5 API for the chat assistant.
\end{itemize}
```
**REPLACE WITH:**
```latex
ThalAI Connect follows a service-based architecture in which each part can be developed, tested, and
deployed on its own. In the minor project the system had four parts. In this major project a mobile
client has been added, and the code that the clients and server share has been moved into a common
package. The parts communicate over HTTPS (REST) and WebSockets.

\section{High-Level Architecture}

The parts of the system are described below:

\begin{itemize}
    \item \textbf{Web Client (Next.js 16)}: A website with role-specific dashboards for Patient, Donor, and Admin users. It calls the backend's REST API (signed in with an HttpOnly session cookie) and receives live updates over a WebSocket.
    \item \textbf{Mobile Client (React Native / Expo SDK 58)} \emph{(new)}: An Android and iOS application for patients and donors (administrators use the website). It uses the same REST API and the same WebSocket events as the website, keeps its sign-in token in the device's secure storage, and receives push notifications.
    \item \textbf{Shared Package} \emph{(new)}: Validation schemas (Zod), TypeScript types, WebSocket event names, and an API client, used by the web client, the mobile client, and the backend, so that all three agree on the shape of every request and response.
    \item \textbf{Backend API and Real-Time Engine (Node.js / Express 5 / TypeScript / Socket.io)}: The centre of the system. It handles sessions and access control, all database access through Mongoose, the SOS lifecycle, donor matching, alert delivery (WebSocket, push, e-mail, SMS), and forwards ML and chat requests to the AI service. Socket.io keeps one room per user, so an alert is delivered only to the donors it is meant for.
    \item \textbf{AI Service (Python / Flask)}: Hosts the four XGBoost models (anemia detection, anemia type, hemoglobin estimation, thalassemia screening) and the chat endpoint, which calls an OpenAI-compatible language-model API.
    \item \textbf{Database (MongoDB)}: Stores users, donor statistics, SOS alerts with their delivery logs, donations, achievements, appointments, and sign-in sessions. User and SOS locations are GeoJSON points with a 2dsphere index.
\end{itemize}

The backend also uses a few external services: the Expo Push Service (which delivers through FCM and
APNs), an SMTP server for e-mail, an SMS gateway (an Android phone running an SMS gateway app, or
Twilio), the OSRM routing service, OpenStreetMap map tiles, and an IP-geolocation service for an
approximate location when GPS is not available.
```

## C20 · 3.3 Technology Stack table
**Where:** Chapter 3, Table "Technology Stack Overview": the rows only

**FIND:**
```latex
\begin{tabular}{|p{3.5cm}|p{4.5cm}|p{6cm}|}
\hline
\textbf{Layer} & \textbf{Technology} & \textbf{Purpose} \\
\hline

User Interface   & Next.js 15, Tailwind CSS v4         & Responsive and role-based dashboards \\
\hline
UI Components    & Lucide Icons, Framer Motion         & Icons and smooth UI animations \\
\hline
Backend API      & Node.js, Express.js, TypeScript     & REST APIs, authentication, business logic \\
\hline
Database         & MongoDB with Mongoose               & NoSQL database and schema management \\
\hline
Real-Time Layer  & Socket.io (WebSocket)               & Instant SOS alerts and live updates \\
\hline
AI / ML Service  & Python, Flask, XGBoost              & Health prediction and inference APIs \\
\hline
ML Libraries     & Scikit-learn, Pandas, NumPy         & Model training and data processing \\
\hline
LLM Integration  & OpenAI GPT-3.5 API                  & Conversational AI assistant \\
\hline
Authentication   & JWT (JSON Web Tokens)               & Secure role-based access control \\
\hline
```
**REPLACE WITH:**
```latex
\begin{tabular}{|p{3.1cm}|p{4.6cm}|p{5.4cm}|}
\hline
\textbf{Layer} & \textbf{Technology} & \textbf{Purpose} \\
\hline

Web Interface      & Next.js 16, React 19, Tailwind CSS v4          & Responsive, role-based dashboards \\
\hline
UI Components      & Lucide Icons, Framer Motion                    & Icons and smooth UI animations \\
\hline
Mobile App (new)   & React Native 0.88, Expo SDK 58, Expo Router    & Android and iOS app for patients and donors \\
\hline
Device APIs (new)  & expo-notifications, expo-location, expo-secure-store & Push alerts, GPS location, secure token storage \\
\hline
Maps (new)         & Leaflet, OpenStreetMap, OSRM                   & Donor maps, live location, route to the patient \\
\hline
Shared Code (new)  & TypeScript, Zod 4                              & Common types and validation for web, mobile, and backend \\
\hline
Backend API        & Node.js, Express 5, TypeScript                 & REST APIs, sessions, business logic \\
\hline
Database           & MongoDB, Mongoose 9                            & Document storage and geospatial queries \\
\hline
Real-Time Layer    & Socket.io 4 (WebSocket)                        & Instant SOS alerts and live updates \\
\hline
Alert Delivery (new) & Expo Push, Nodemailer, SMS gateway / Twilio  & Reach donors whose app is closed \\
\hline
AI / ML Service    & Python, Flask, XGBoost 3                       & Health prediction APIs \\
\hline
ML Libraries       & scikit-learn, Pandas, NumPy, joblib            & Training, data processing, model storage \\
\hline
LLM Integration    & OpenAI-compatible API (OpenAI, Groq, xAI) with a built-in fallback & AI health assistant \\
\hline
Authentication     & JWT with server-side sessions, bcrypt          & Revocable sign-in and role-based access \\
\hline
Testing (new)      & Jest, Supertest                                & Automated API, access, and security tests \\
\hline
```

## C21 · 3.4 Database Design: all seven models
**Where:** Chapter 3, Database Design: the list.
The old statuses (PENDING / ACCEPTED / RESOLVED), the availability values, and "DonationHistory" don't match the code.

**FIND:**
```latex
    \item \textbf{User Model}: Implement role-based access control (Patient / Donor / Admin) that is connected with user authentication and protected through JWT-based middleware for securing the API.
    \item \textbf{DonorProfile Model}: Update User model with blood group, number of donations, availability (Available / Unavailable / In Recovery) and location for effective donor search and match by proximity.
    \item \textbf{SOSAlert Model}: Manage statuses of emergency blood requests (PENDING ACCEPTED RESOLVED) while saving patient info, necessary blood type, place, and donor details.
    \item \textbf{DonationHistory Model}: Document the entire blood donation record to calculate donor accomplishments, contribution points, and reputation levels.
    % \item \textbf{ChatMessage Model}: Stores communication between patient and donor within an SOS event for traceability.
```
**REPLACE WITH:**
```latex
    \item \textbf{User Model}: One document per account, with its role (patient / donor / admin), bcrypt-hashed password, blood group, phone number, location as a GeoJSON point (2dsphere index), availability (Available / Maybe / Offline), date of last donation, failed-login counter and lock time, and the push tokens of the user's phones (iOS / Android).
    \item \textbf{DonorProfile Model}: A donor's statistics: total donations, date of last donation, SOS alerts received and accepted (the response rate), and impact points used for the leaderboard.
    \item \textbf{SOSAlert Model}: One emergency request: the patient, blood group needed, hospital, and location; its status --- \texttt{active} while waiting, \texttt{resolved} once a donor accepts, \texttt{completed} once the patient confirms the donation, or \texttt{expired} / \texttt{cancelled}; the list of donor responses and the accepted donor; whether it is an open SOS or a direct request to one donor; its escalation and expiry times; and a delivery log with one entry per alert sent (channel, recipient, and result: sent, failed, or skipped).
    \item \textbf{Donation Model}: Each donation (donor, date, hospital, units, verification status), used for donation history, achievements, and the 90-day eligibility rule.
    \item \textbf{Achievement Model}: The badges (bronze, silver, gold, and others) a donor has earned.
    \item \textbf{Appointment Model} \emph{(new)}: A patient's planned transfusions and check-ups, together with the next transfusion predicted from their own history.
    \item \textbf{Session Model} \emph{(new)}: One document per sign-in (device type, creation, last use, expiry, and revocation time). Checking it on every request is what makes logout and ``sign out other devices'' take effect immediately.
```

## C22 · 3.5 Diagrams: updated captions + three new diagrams
**Where:** Chapter 3, Data Flow Diagrams: the whole list of figures

**FIND:**
```latex
\item \textit{High-Level Architecture Diagram}
\vspace{0.5cm}
\begin{center}
\includegraphics[width=0.75\linewidth]{architecture.png}
\captionof{figure}{High-Level Architecture Diagram}
\end{center}
\vspace{0.8cm}

\item \textit{SOS Emergency Workflow Diagram}
\begin{center}
\includegraphics[width=1.1\linewidth]{sos_workflow.png}
\captionof{figure}{SOS Emergency Workflow Diagram}
\vspace{0.8cm}
\end{center}
\vspace{0.8cm}

\item \textit{Health Guard Workflow Diagram}
\begin{center}
\includegraphics[width=0.5\linewidth]{health_workflow.png}
\captionof{figure}{Health Guard Workflow Diagram}
\end{center}
\vspace{0.8cm}

\item \textit{SOSAlert Entity Relationship Diagram}
\begin{center}
\includegraphics[width=0.75\linewidth]{er_diagram.png}
\captionof{figure}{SOSAlert Entity Relationship Diagram}
\end{center}
\vspace{0.8cm}
```
**REPLACE WITH:**
```latex
\item \textit{High-Level Architecture Diagram}
\vspace{0.5cm}
\begin{center}
% TODO: redraw architecture.png with the mobile client, the shared package, and the external services
\includegraphics[width=0.75\linewidth]{architecture.png}
\captionof{figure}{High-Level Architecture: web and mobile clients, shared package, backend, AI service, database, and external services}
\end{center}
\vspace{0.8cm}

\item \textit{SOS Emergency Workflow Diagram}
\begin{center}
% TODO: redraw sos_workflow.png: SOS -> matching (15 km, then 50 km) -> socket / push / e-mail / SMS -> first accept wins -> patient notified -> donation confirmed
\includegraphics[width=1.1\linewidth]{sos_workflow.png}
\captionof{figure}{SOS Emergency Workflow with live, push, e-mail, and SMS delivery}
\vspace{0.8cm}
\end{center}
\vspace{0.8cm}

\item \textit{Health Guard Workflow Diagram}
\begin{center}
\includegraphics[width=0.5\linewidth]{health_workflow.png}
\captionof{figure}{Health Guard (ML Prediction) Workflow Diagram}
\end{center}
\vspace{0.8cm}

\item \textit{Entity Relationship Diagram}
\begin{center}
% TODO: redraw er_diagram.png with all seven models: User, DonorProfile, SOSAlert, Donation, Achievement, Appointment, Session
\includegraphics[width=0.75\linewidth]{er_diagram.png}
\captionof{figure}{Entity Relationship Diagram}
\end{center}
\vspace{0.8cm}

\item \textit{Mobile App Navigation} \emph{(new)}
\begin{center}
% TODO: add mobile_navigation.png: sign-in -> role check -> donor tabs (Home, Alerts, History, Profile) or patient tabs (Home, Donors, Health, My SOS, Profile)
\includegraphics[width=0.85\linewidth]{mobile_navigation.png}
\captionof{figure}{Mobile app navigation: donor and patient tabs, chosen by role}
\end{center}
\vspace{0.8cm}

\item \textit{Sign-in and Session Sequence} \emph{(new)}
\begin{center}
% TODO: add auth_sequence.png: login -> Session document -> signed token -> each request checks the session -> socket ticket for the WebSocket
\includegraphics[width=0.85\linewidth]{auth_sequence.png}
\captionof{figure}{Session-based sign-in and WebSocket ticket sequence}
\end{center}
\vspace{0.8cm}

\item \textit{Location Lookup} \emph{(new)}
\begin{center}
% TODO: add location_flow.png: precise GPS -> quick GPS -> location saved on the account -> approximate IP location -> pick on map
\includegraphics[width=0.6\linewidth]{location_flow.png}
\captionof{figure}{Location lookup with fallbacks}
\end{center}
\vspace{0.8cm}
```

## C23 · 4.1 Web Frontend: Next.js 16, real dashboards, maps, SOS flow
**Where:** Chapter 4, from "Frontend Implementation (Next.js 15)" to the end of "SOS User Interface Flow".
The old text described in-app chat, which doesn't exist.

**FIND:**
```latex
\section{Frontend Implementation (Next.js 15)}

Next.js 15 is the main technology behind the frontend. This gives us both server-side rendering (SSR) and static site generation (SSG) capabilities to deliver a powerful user experience and great SEO results. The application is beautifully designed using the latest version of Tailwind CSS (v4), and UI animations are handled skillfully by Framer Motion tool. Besides, a really nice and very consistent icon library is provided by Lucide Icons.

\subsection{Role-Based Dashboards}

What really stands out is how different each interface feels - like stepping into a new world based on who it is logged in as.

\begin{itemize}
    \item \textbf{Patient Dashboard}: One shows live hemoglobin trends, CBC forms for AI evaluation, a single tap SOS button, current SOS alerts, chat with matched donors, and an AI assistant floating nearby..
    \item \textbf{Donor Dashboard}: Another displays incoming SOS pop-ups with patient data, blood type needs, location, donation history, badges, and a toggle to check availability.
    \item \textbf{Admin Dashboard}:A third offers a wide shot of ongoing SOS cases, donor stats, user lists managed centrally, and system performance indicators, all seen at once.
\end{itemize}

\subsection{SOS User Interface Flow}

With a donor accepting the SOS, the interface jumps straight to showing contact info and unlocks in-app chat. The frontend pulls data from the backend using Socket.
Awaiting confirmation, users see a "Waiting for response" screen until someone agrees, when everything shifts to active conversation mode.
```
**REPLACE WITH:**
```latex
\section{Web Frontend Implementation (Next.js 16)}

The website is built with Next.js~16~\cite{nextjs} and React~19, styled with Tailwind CSS~v4, animated
with Framer Motion, and uses the Lucide icon set. Every number and list on the dashboards is loaded
from the backend for the signed-in user; the website contains no sample or placeholder data.

\subsection{Role-Based Dashboards}

Each role sees its own dashboard after sign-in:

\begin{itemize}
    \item \textbf{Patient Dashboard}: The date of the next transfusion, predicted from the gaps between the patient's own past transfusions; a form to log transfusions; compatible donors nearby, with a distance filter and a map; the CBC form for ML predictions; the one-tap SOS button; SOS history with a ``Donation received'' button; and the AI assistant.
    \item \textbf{Donor Dashboard}: Incoming SOS alerts with the blood group needed, the hospital, and the distance; Accept and Decline buttons; an availability switch; a map card with the donor's own location; donation history with PDF and CSV export; and achievements.
    \item \textbf{Admin Dashboard}: Platform statistics, user management, and the SOS delivery log, which shows every alert sent on every channel and whether it was delivered.
\end{itemize}

\subsection{Maps and Location}

Maps use Leaflet~2~\cite{leaflet} with OpenStreetMap tiles~\cite{osm}. A ``Locate me'' button finds
the user's position, and ``Pick on map'' lets the user set it by hand. ``Show route'' asks the backend
for a road route (computed by OSRM~\cite{osrm2011}), draws it on the map with its distance and travel
time, and a ``Navigate'' button opens turn-by-turn directions. The position is found in this order:
precise GPS, then a quick lower-accuracy GPS fix, then the location saved on the account, then an
approximate location from the IP address. When a step fails, the page tells the user how to fix it
(for example, how to allow location access in the browser).

\subsection{SOS User Interface Flow}

The patient chooses the blood group needed and, optionally, the hospital; the location comes from the
device. A second tap confirms, so an SOS is never sent by accident. While no donor has accepted, the
patient sees that the request is waiting. When a donor accepts, the backend sends a
\texttt{sos-accepted} event, and the accepting donor's name and phone number appear immediately so
the patient can call them. After the donation, the patient taps ``Donation received''. This records
the donation exactly once (a repeated tap changes nothing) and notifies the donor with a
\texttt{donation-recorded} event.
```

## C24 · 4.2 Backend: layering
**Where:** Chapter 4, start of "Backend API Implementation" (there are no controllers in the code)

**FIND:**
```latex
The backend is developed using Node. js with Express. js, using TypeScript for type safety of all API contracts. The server follows a layered architectural style:
Routes $\rightarrow$ Controllers $\rightarrow$ Services $\rightarrow$ Models.
```
**REPLACE WITH:**
```latex
The backend is written in TypeScript on Node.js with Express~5. It follows a layered style:
Routes $\rightarrow$ Middleware $\rightarrow$ Services $\rightarrow$ Models. Routes are grouped by
feature (authentication, SOS, donors, patient, admin, AI, directions); middleware checks the session,
the user's role, and rate limits; services hold the matching, scoring, notification, and session
logic; and Mongoose models describe the stored data. Request bodies are validated with the Zod
schemas from the shared package.
```

## C25 · 4.2.1 Authentication System: server-side sessions
**Where:** Chapter 4, Authentication System, the whole paragraph

**FIND:**
```latex
User authentication is done with JSON Web Token (JWT). After a successful login, the server sends out a signed JWT which encodes the user's ID and role. For all the protected endpoints of the API, there is a security middleware that checks the token's signature and validity. Also, a different role-authorization middleware confirms whether the user's role is allowed to access the requested resource.
```
**REPLACE WITH:**
```latex
In the minor project a signed JSON Web Token (JWT)~\cite{jwt} alone proved who the user was, so a token
stayed valid until it expired, even after logout. The major project adds \textbf{server-side
sessions}. At login the server creates a Session document and signs a JWT (HS256, with a fixed
issuer and audience) that contains only the user's id and the session's id. The website keeps the
token in an HttpOnly cookie; the mobile app keeps it in the phone's secure storage and sends it as a
bearer token. On every request the middleware checks the signature \emph{and} that the session still
exists and has not been revoked, so logout and ``sign out other devices'' take effect immediately.
Users can list their active sessions and revoke any of them. A separate middleware then checks that
the user's role may use the requested route.

Further protections, following OWASP guidance~\cite{owasp}:
\begin{itemize}
    \item Passwords are stored as bcrypt hashes and must be 8--128 characters with at least one letter and one digit.
    \item Five failed logins lock the account for 15 minutes. A login for an unknown e-mail still performs a bcrypt comparison, so response times do not reveal which accounts exist.
    \item Login, SOS, and location endpoints are rate-limited.
    \item A WebSocket connection needs a socket ticket: a separate token that is valid for 60 seconds and tied to the user's session.
    \item API responses are marked \texttt{Cache-Control: no-store}; an ended or invalid session receives HTTP 401 and its cookie is cleared.
\end{itemize}
```

## C26 · 4.2.2 SOS Management API table: the real endpoints
**Where:** Chapter 4, Table "SOS Management API Endpoints".
`/sos/:id/accept`, `/sos/:id/resolve` and `/sos/active` don't exist in the code.

**FIND:**
```latex
\begin{tabular}{|l|l|p{8cm}|}
\hline
\textbf{Method} & \textbf{Endpoint} & \textbf{Description} \\
\hline
POST & /api/sos              & Create a new SOS alert. Triggers donor query and Socket.io broadcast. \\
\hline
POST & /api/sos/:id/accept   & Donor accepts SOS. Updates status to ACCEPTED, locks further responses. \\
\hline
POST & /api/sos/:id/resolve  & Marks SOS as RESOLVED. Triggers donation history entry and badge award. \\
\hline
GET  & /api/sos/active       & Returns all currently active SOS alerts (Admin view). \\
\hline
\end{tabular}
```
**REPLACE WITH:**
```latex
\small
\begin{tabular}{|l|l|p{6.3cm}|}
\hline
\textbf{Method} & \textbf{Endpoint} & \textbf{Description} \\
\hline
POST & \texttt{/api/sos}                      & Patient raises an SOS: finds and ranks donors, then alerts them live and by push, e-mail, and SMS. \\
\hline
POST & \texttt{/api/sos/public}               & Emergency SOS without an account (a short guest session is created). \\
\hline
POST & \texttt{/api/sos/respond}              & Donor accepts or declines; the first accept wins. \\
\hline
POST & \texttt{/api/sos/:id/complete}         & Patient confirms the donation was received; recorded exactly once. \\
\hline
GET  & \texttt{/api/sos}                      & The patient's own requests, with the accepting donor's name and phone. \\
\hline
GET  & \texttt{/api/sos-alerts}               & The donor's incoming alerts. \\
\hline
GET  & \texttt{/api/donors/nearby}            & Available, compatible donors near a point (patient view). \\
\hline
GET  & \texttt{/api/directions}               & Road route between two points (OSRM). \\
\hline
GET  & \texttt{/api/location/approx}          & Approximate location from the IP address. \\
\hline
GET  & \texttt{/api/admin/sos-delivery-logs}  & Every alert sent, per channel, with its result (admin). \\
\hline
\end{tabular}
\normalsize
```

## C27 · 4.2.3 Donor Matching Engine: radius steps and scoring
**Where:** Chapter 4, Donor Matching Engine, the whole paragraph

**FIND:**
```latex
Once an SOS request is activated, the donor matching algorithm operates in the background without waiting. It retrieves the DonorProfile data from MongoDB, selecting the potential donors with the matching characteristics out of blood type (either exact match or universal donor), availability status that should be Available, and eligible recovery period (last donation date must be over 90 days).After that, the list of qualified donors is contacted using Socket.io, where the SOS alerts are directly pushed to their live connections. The way of targeting by this method leads to effective delivery of the notifications, minimizing unnecessary broadcasts, and at the same time, it improves the whole system's responsiveness and scalability.
```
**REPLACE WITH:**
```latex
When an SOS is raised, the backend runs a geospatial query on the User collection (2dsphere index) for
donors who:
\begin{itemize}
    \item have a blood group that can be given to the requested group (full ABO and Rh compatibility, not only exact match or O-negative);
    \item are marked \emph{Available};
    \item have not donated in the last 90 days, or have never donated;
    \item are within 15~km of the patient --- or within 50~km if nobody qualifies within 15~km.
\end{itemize}
The qualifying donors are ranked by a weighted score, and the best five are alerted:
\begin{equation}
  S = 0.4\,S_{\text{distance}} + 0.3\,S_{\text{availability}} + 0.2\,S_{\text{recency}} + 0.1\,S_{\text{response}}
\end{equation}
where each part lies between 0 and 1: nearer donors, available donors, donors whose last donation is
longer ago, and donors with a higher past response rate score higher. Donors who are online receive
the alert instantly over Socket.io; the others receive it by push notification, e-mail, and SMS
(Section~\ref{sec:delivery}).

Patients can also browse donors themselves (\texttt{/api/donors/nearby}): the server returns only
available, eligible donors whose blood suits the signed-in patient, within the chosen distance
(at most 750~km and 50 donors), together with the distance and the date of their last donation.
```

## C28 · 4.2.4 Race Condition Prevention: real statuses + new delivery section
**Where:** Chapter 4, Race Condition Prevention. The section on offline alert delivery is added right after it.

**FIND:**
```latex
One of the main challenges in the SOS system is to prevent multiple donors from accepting the same alert at the same time. The issue is addressed by a single atomic MongoDB \texttt{findOneAndUpdate} command that changes the SOS status to ACCEPTED and sets \texttt{acceptedBy} only if the status is PENDING at that very time. The Socket.io layer then broadcasts a \texttt{status-update} event to all connected donors that turns off the accept option immediately and maintains the real-time consistency.
```
**REPLACE WITH:**
```latex
Two donors may press ``Accept'' on the same alert at the same moment. This is handled by a single
atomic MongoDB \texttt{findOneAndUpdate}. It only matches the alert if it is still \texttt{active},
has no accepted donor yet, has not already been answered by this donor, and (for a direct request)
was sent to this donor. In the same step it records the response, sets \texttt{acceptedDonor}, and
changes the status to \texttt{resolved}. Only the first request can match; every later one receives
``Alert already handled or expired''. The winning donor is then marked as busy (availability
\emph{Maybe}), earns 20 impact points, and the patient receives the \texttt{sos-accepted} event
with the donor's name and phone number.

The same pattern is used wherever something must happen exactly once: confirming a donation (a
second ``Donation received'' tap is answered with ``already recorded'') and expiring an alert (each
alert is claimed by one update, so the patient is told only once even if two servers are running).

\subsection{Alerts to Offline Donors and Escalation}
\label{sec:delivery}

A WebSocket only reaches donors who have the app or website open. For the others, the backend sends
the same alert through three more channels:
\begin{itemize}
    \item \textbf{Push notification} to every phone the donor has registered, through the Expo Push Service~\cite{expopush} (which delivers through FCM on Android and APNs on iOS). Tapping the notification opens that SOS in the app.
    \item \textbf{E-mail} through an SMTP server (Nodemailer).
    \item \textbf{SMS} through an Android phone running an SMS gateway app (free, using the phone's SIM), or WhatsApp/SMS through Twilio if a Twilio account is configured.
\end{itemize}
Every attempt is written to the alert's delivery log with its channel, recipient, and result
(\emph{sent}, \emph{failed}, or \emph{skipped}), which administrators can review.

An SOS that nobody accepts is handled by a background \emph{sweeper} that runs at a fixed interval.
After 30 seconds without an accept, it escalates the alert (for example by messaging the hospital's
phone number, if one is configured). After 10 minutes the alert expires and the patient is told by
message. Earlier versions used an in-memory timer per alert, which was lost if the server restarted.
The sweeper keeps its state (\texttt{escalateAt}, \texttt{escalated}, \texttt{expiresAt}) in the
database, so pending escalations survive restarts.

\subsection{Gamification and Reports}

Each accepted SOS adds to the donor's response statistics and impact points. Donors earn badges
(bronze, silver, gold, and others) as their donations grow, and a leaderboard ranks donors by impact.
Donors can download their donation history as a PDF report or as a CSV file.
```

## C29 · 4.3 AI Service: the four real models + the real chatbot
**Where:** Chapter 4, from "Hemoglobin Prediction Model (XGBoost Regressor)" to the end of "Conversational AI Assistant".
The old text said 2 models, a 6-class classifier with a thalassemia class, grid search, `pickle`, and `/predict/hb`. None of these matches the code.

**FIND:**
```latex
\subsection{Hemoglobin Prediction Model (XGBoost Regressor)}

The hemoglobin estimation model is developed using extensive anonymized clinical records that mainly have CBC parameters. The required feature vector comprises eight factors: patient age gender Red Blood Cell (RBC) count, Packed Cell Volume (PCV), Mean Corpuscular Volume (MCV), Mean Corpuscular Hemoglobin (MCH), Mean Corpuscular Hemoglobin Concentration (MCHC), and Red Cell Distribution Width (RDW).

XGBoost Regressor is picked as it gives excellent results with structured medical data, can handle missing data well, and has inbuilt regularization (L1 and L2) that helps in reducing overfitting, especially in small clinical datasets. Grid search with cross-validation is used for hyperparameter tuning, focusing on minimizing Root Mean Squared Error (RMSE).

Using Python's pickle module, the trained model is stored as a binary file and loaded when Flask starts. The /predict/hb API receives CBC features in JSON format and sends back the predicted hemoglobin values. Besides, the backend calculates the Hemoglobin Decline Rate ($\Delta$Hb/$\Delta$t) based on the patient's historical data so that the dashboard can predict when the user's level might become critically low ($< 7$ g/dL).


\subsection{Anemia Classification Model (XGBoost Classifier)}

The anemia classification machine makes use of a multi-class XGBoost classifier to assign blood samples to one of the six classes, namely: No Anemia Microcytic Normocytic Macrocytic Iron Deficiency, and Thalassemia-Associated Anemia, based on their CBC features.
The model produces a probability distribution over all classes, and the class with the maximum probability (argmax) is taken as the prediction, while the corresponding confidence scores are shown on the patient dashboard.

\subsection{Conversational AI Assistant}

The AI assistant uses the OpenAI GPT-3.5 API and works based on a system prompt that clearly sets its character as a good and understanding Thalassemia care partner. The prompt incorporates thalassemia care diet transfusion timings, and usage rules of the platform.
Besides that, it can also detect very serious symptoms (for example, extreme tiredness or faintness) and pre-emptively give proper advice, like suggesting the person to quickly use the SOS system.
```
**REPLACE WITH:**
```latex
\subsection{Training Pipeline}

All four models are trained by one reproducible script (\texttt{train\_models.py}). Each dataset is
split into 80\% training and 20\% test data with a fixed random seed (42); the classifiers use a
stratified split so that every class keeps its share. Each model is an XGBoost model~\cite{chen2016}
with fixed hyperparameters, trained with scikit-learn utilities~\cite{scikit}. The trained models are
saved with \texttt{joblib}, and a metadata file (\texttt{model\_metadata.json}) records each model's
feature order, class labels, and test scores. The Flask service reads this file when it starts, so
the labels shown to users always match the trained model.

The backend endpoint \texttt{POST /api/patient/predictions/model} forwards the patient's CBC values to
the Flask endpoint \texttt{POST /api/ml/predict}, which is protected by an API key and checks every
value against a sensible range. If the Flask service is unreachable, the backend answers from its own
rule-based clinical engine, so the patient still receives a result.

\subsection{Anemia Detection Model (XGBoost Classifier)}

A binary classifier decides whether a sample shows anemia, from five inputs: gender, hemoglobin, MCH,
MCHC, and MCV (1,421 records). Because hemoglobin itself is an input, this task is close to a
threshold rule, which explains its perfect test score (Chapter~5).

\subsection{Anemia Type Classification Model (XGBoost Classifier)}

A multi-class classifier assigns a full CBC (14 values: WBC, lymphocyte and neutrophil percentages
and counts, RBC, HGB, HCT, MCV, MCH, MCHC, platelets, PDW, and PCT) to one of nine classes: Healthy,
Iron deficiency anemia, Leukemia, Leukemia with thrombocytopenia, Macrocytic anemia, Normocytic
hypochromic anemia, Normocytic normochromic anemia, Other microcytic anemia, and Thrombocytopenia
(1,281 records). The class labels are read from the data itself. The class with the highest
probability is shown together with its confidence. This model has no thalassemia class; thalassemia
is handled by the dedicated screening model below.

\subsection{Hemoglobin Estimation Model (XGBoost Regressor)}

A regressor estimates hemoglobin from ten other CBC values: age, sex, RBC, PCV, MCV, MCH, MCHC, RDW,
total leukocyte count (TLC), and platelets (364 records; 400 trees of depth 4, learning rate 0.08).
It estimates the \emph{current} hemoglobin from the other values, which is useful as a consistency
check on a report; it does not forecast future values.

The date of the next transfusion is predicted separately by the backend from the patient's own
records: it is the last transfusion date plus the average gap between past transfusions (at least
14 days). With only one record, a 21-day cycle is assumed and the date is marked as an estimate.

\subsection{Thalassemia Screening Model (XGBoost Classifier)} % new in the major project

A screening model sorts a routine CBC (age, sex, RBC, hemoglobin, MCV, MCH, MCHC, RDW) into four
groups: Beta thalassemia, HbE, Normal, and Other variant. It is trained on 13,025 HPLC-confirmed
diagnoses from an Indian population. About 90\% of these records are Normal, so training uses
balanced sample weights to make the rare groups count. A screening tool must above all not miss
abnormal cases, so the model flags a sample when the probability of ``not Normal'' is at least 0.2.
This threshold was chosen as the lowest one that keeps specificity at or above 0.80. A flag means
``refer for confirmatory HPLC testing'', not a diagnosis, and the result says so.

\subsection{Conversational AI Assistant}

The assistant uses a system prompt that sets its role as a caring thalassemia care partner and gives
it knowledge of diet, transfusion timing, chelation, donor eligibility, and how to use the platform.
For serious symptoms it advises the patient to use the SOS button or contact emergency care. It calls
an OpenAI-compatible API~\cite{openai}; the provider (OpenAI, Groq, or xAI) is chosen from the
configured API key, and several models are tried in turn (for example GPT-OSS-120B, Llama~3.3~70B,
and Llama~3.1~8B on Groq). If no language model can be reached, a built-in rule-based assistant in
the backend answers common questions on chelation, diet, transfusions, donation, and emergencies, so
the assistant never goes silent.
```

## C30 · 4.4 Real-Time Engine: real events + mobile section
**Where:** Chapter 4, Real-Time Engine Implementation. A new section, **Mobile Application Implementation**, is added right after it.

**FIND:**
```latex
A Socket.io server is integrated into the Node.js/Express backend, where each user registers with a unique user ID and role. This enables efficient mapping between users and their active socket connections, allowing precise and targeted communication.

Upon receiving an SOS trigger, the backend performs donor matching and emits a \texttt{NEW\_SOS\_ALERT} event only to the relevant donor sockets instead of broadcasting globally. This approach reduces noise, enhances privacy, and improves system scalability.
```
**REPLACE WITH:**
```latex
A Socket.io server~\cite{socketio} runs inside the backend. To connect, a client first asks the API
for a socket ticket (valid for 60 seconds and tied to its session) and presents it in the WebSocket
handshake. The server then puts the connection in a room named after the user's id, so a message
can be sent to exactly one user on all their open devices. Events are never broadcast to everyone.
The event names live in the shared package, so the web app, mobile app, and backend use exactly the
same names:

\begin{table}[H]
\caption{Real-Time (Socket.io) Events}
\label{tab:events}
\centering
\begin{tabular}{|l|l|p{7cm}|}
\hline
\textbf{Event} & \textbf{Sent to} & \textbf{Meaning} \\
\hline
\texttt{sos-alert}         & Donor   & A new SOS or a direct request for this donor. \\
\hline
\texttt{sos-accepted}      & Patient & A donor accepted; includes the donor's name and phone. \\
\hline
\texttt{sos-status}        & Both    & The SOS was completed or cancelled. \\
\hline
\texttt{donor-location}    & Patient & The accepted donor's current position. \\
\hline
\texttt{donation-recorded} & Donor   & The patient confirmed the donation. \\
\hline
\end{tabular}
\end{table}

\section{Mobile Application Implementation} % new in the major project

The mobile application is built with React Native~0.88~\cite{reactnative} and Expo SDK~58~\cite{expo}
and runs on Android and iOS from one TypeScript codebase. It talks to the same backend as the website
and imports the same types, validation schemas, and event names from the shared package.

\subsection{Navigation and Roles}

Screens are organised with Expo Router (one file per screen). After sign-in, protected route groups
show each user only the screens of their own role: donors get the donor tabs, patients get the
patient tabs, and administrator accounts are directed to the website. Users can register in the app
as a donor or as a patient.

\begin{itemize}
    \item \textbf{Donor app}: \emph{Home} (availability switch and live connection status), \emph{Alerts} (incoming SOS requests), an \emph{SOS detail} screen with a map showing the donor and the patient and an Accept button, \emph{History}, and \emph{Profile}.
    \item \textbf{Patient app}: \emph{Home} (send an SOS with a confirming second tap, the SOS in progress, how many compatible donors are available within 25~km, and the next transfusion date), \emph{Donors} (map and list with a distance filter, ``Available now'' status, last donation, and a ``Request blood'' button), \emph{Health} (the ML prediction form and results), \emph{My SOS} (past requests and the ``Donation received'' button), and \emph{Profile}.
\end{itemize}

\subsection{Push Notifications}

On sign-in, a donor's phone asks for notification permission, creates an Android notification
channel for SOS alerts, and registers its Expo push token with the backend
(\texttt{POST /api/me/push-token}). Tapping an SOS notification opens that SOS directly in the app.
Push notifications need a development or store build of the app. In the Expo Go test app the
notification setup is skipped safely, and alerts still arrive live over the WebSocket while the app
is open.

\subsection{Location and Maps}

The app reads the GPS position with \texttt{expo-location} and saves it to the account
(\texttt{POST /api/me/location}) so that matching uses the donor's real position. Maps are drawn by
Leaflet inside a WebView with OpenStreetMap tiles. Leaflet is loaded from a CDN with Subresource
Integrity (SRI) hashes, so a modified file would be refused. Map pop-ups are built from plain text
rather than HTML, so a user's name cannot inject code. A ``Directions'' button opens the phone's maps
application for turn-by-turn navigation.

\subsection{Secure Storage and Testing on a Device}

The sign-in token is kept in the phone's secure storage (\texttt{expo-secure-store}), never in plain
storage. During development the app was run on a real Android phone with Expo Go, with the phone and
the development computer on the same network (the phone's hotspot).
```

## C31 · 4.5 UI Overview: retake note + new web screenshots
**Where:** Chapter 4, start of Application UI Overview

**FIND:**
```latex
\section{Application UI Overview}

% \noindent\textit{NOTE FOR STUDENT: This section is critical and requires you to add actual
% screenshots from your running application. Please add screenshots for the following views:}
```
**REPLACE WITH:**
```latex
\section{Application UI Overview}

% TODO: retake every web screenshot from the current build (the minor-project screenshots show the old
% UI and sample data). Keep the same file names, or change them below.

\subsection{Web Application}
```

## C32 · UI Overview: new captions for the ML and map screenshots
**Where:** Chapter 4, UI Overview, the ML Prediction figure

**FIND:**
```latex
\captionof{figure}{AI-based transfusion prediction with health risk analysis and trends}
```
**REPLACE WITH:**
```latex
\captionof{figure}{ML prediction page: anemia detection, anemia type, hemoglobin estimate, and thalassemia screen}
```

## C33 · UI Overview: Find Donors caption
**Where:** Chapter 4, UI Overview, the Find Donors figure

**FIND:**
```latex
\captionof{figure}{Map-based interface for locating nearby blood donors}
```
**REPLACE WITH:**
```latex
\captionof{figure}{Find Donors: compatible available donors on an OpenStreetMap map, with a distance filter}
```

## C34 · UI Overview: add web route + admin logs, then all mobile screenshots
**Where:** Chapter 4, UI Overview: the last web figure (Admin Dashboard) and the end of the list

**FIND:**
```latex
\captionof{figure}{Admin panel for managing users, monitoring system activity, and logs}
\end{center}

\end{itemize}
```
**REPLACE WITH:**
```latex
\captionof{figure}{Admin panel for managing users, monitoring system activity, and logs}
\end{center}

\item \textit{Route to a Donor} \emph{(new)}
\vspace{0.5cm}
\begin{center}
% TODO: add web_route_map.png (patient dashboard map after pressing "Show route")
\includegraphics[width=1\linewidth]{web_route_map.png}
\vspace{0.5cm}
\captionof{figure}{Road route from the patient to a donor, with distance and travel time}
\end{center}

\item \textit{SOS Delivery Log} \emph{(new)}
\vspace{0.5cm}
\begin{center}
% TODO: add admin_delivery_logs.png (admin -> SOS logs page)
\includegraphics[width=1\linewidth]{admin_delivery_logs.png}
\vspace{0.5cm}
\captionof{figure}{Admin view of every SOS alert sent, per channel, with its delivery result}
\end{center}

\end{itemize}

\subsection{Mobile Application} % new in the major project

% TODO: take these screenshots on the phone (portrait). Put the files next to the .tex file with these names.

\begin{figure}[H]
\centering
\begin{subfigure}[t]{0.31\linewidth}\centering
  \includegraphics[width=\linewidth]{m_login.png}
  \caption{Sign in}
\end{subfigure}\hfill
\begin{subfigure}[t]{0.31\linewidth}\centering
  \includegraphics[width=\linewidth]{m_register.png}
  \caption{Register as donor or patient}
\end{subfigure}\hfill
\begin{subfigure}[t]{0.31\linewidth}\centering
  \includegraphics[width=\linewidth]{m_donor_home.png}
  \caption{Donor home}
\end{subfigure}
\caption{Mobile app: sign-in and donor home}
\end{figure}

\begin{figure}[H]
\centering
\begin{subfigure}[t]{0.31\linewidth}\centering
  \includegraphics[width=\linewidth]{m_sos_push.png}
  \caption{SOS push notification}
\end{subfigure}\hfill
\begin{subfigure}[t]{0.31\linewidth}\centering
  \includegraphics[width=\linewidth]{m_sos_detail.png}
  \caption{SOS detail with map}
\end{subfigure}\hfill
\begin{subfigure}[t]{0.31\linewidth}\centering
  \includegraphics[width=\linewidth]{m_my_sos.png}
  \caption{Patient: My SOS}
\end{subfigure}
\caption{Mobile app: receiving and answering an SOS}
\end{figure}

\begin{figure}[H]
\centering
\begin{subfigure}[t]{0.31\linewidth}\centering
  \includegraphics[width=\linewidth]{m_patient_home.png}
  \caption{Patient home}
\end{subfigure}\hfill
\begin{subfigure}[t]{0.31\linewidth}\centering
  \includegraphics[width=\linewidth]{m_donors_map.png}
  \caption{Donors near you}
\end{subfigure}\hfill
\begin{subfigure}[t]{0.31\linewidth}\centering
  \includegraphics[width=\linewidth]{m_health.png}
  \caption{Health (ML prediction)}
\end{subfigure}
\caption{Mobile app: patient home, donor map, and ML prediction}
\end{figure}
```

## C35 · 5.1 Results Overview
**Where:** Chapter 5, Overview

**FIND:**
```latex
This chapter presents a structured examination of ThalAI Connect from three main perspectives: the performance of the instant SOS system, the accuracy of the machine learning models in their forecasts, and the overall user-friendliness of the platform as revealed by testing and feedback.
```
**REPLACE WITH:**
```latex
This chapter evaluates ThalAI Connect from four perspectives: the speed and correctness of the SOS
system on the web and on phones, the accuracy of the four machine learning models, the automated
test suite, and testing of the mobile application on a real device.
```

## C36 · 5.2 SOS Performance: measured on phones
**Where:** Chapter 5, the bullet list under Real-Time SOS System Performance.
Don't reuse "<300 ms" and "100%" unless you measure them again. Fill in the TODO cells after testing with two phones.

**FIND:**
```latex
\begin{itemize}
    \item \textbf{SOS Notification Latency}: On average, the latency in an ideal local network when sending a SOS trigger and notifying a donor receiver via Socket. io was measured at less than 300 milliseconds, which guarantees almost instant user experience.
    \item \textbf{Donor Matching Accuracy}: During the testing, the matching engine was always able to select donors based on their blood group and availability with absolute accuracy (100\%), and no false positives were detected.
    \item \textbf{Race Condition Prevention}: Multiple accept requests (simulated in several browser sessions) were processed correctly: only the initial request changed the SOS status to ACCEPTED, while the rest returned proper error messages.
\end{itemize}
```
**REPLACE WITH:**
```latex
\begin{table}[H]
\caption{SOS Delivery Measurements}
\label{tab:sos_perf}
\centering
\renewcommand{\arraystretch}{1.2}
\begin{tabular}{|p{6cm}|p{2.8cm}|p{4cm}|}
\hline
\textbf{Measurement} & \textbf{Result} & \textbf{How it was measured} \\
\hline
SOS to donor alert, website (WebSocket)       & TODO ms & Average of TODO runs on the same network \\
\hline
SOS to donor alert, phone with app open       & TODO ms & Average of TODO runs, phone on mobile data \\
\hline
SOS to push notification, phone with app closed & TODO s & Average of TODO runs \\
\hline
Two donors accept at the same time            & Only one accepted & Two phones, TODO attempts \\
\hline
\end{tabular}
\end{table}
% TODO: fill in the table after measuring with two phones (time from pressing SOS to the alert appearing).

\begin{itemize}
    \item \textbf{Donor Matching Correctness}: Automated tests check that a patient is shown only donors whose blood group is compatible with their own, and that each part of the ranking score behaves as designed (distance 40\%, availability 30\%, recency 20\%, response 10\%). The end-to-end flow also checks that a donor who has just donated is not matched again during the 90-day wait.
    \item \textbf{Race Condition Prevention}: Because acceptance is a single atomic update, only the first accept succeeds; every later accept receives ``Alert already handled or expired''. Confirming a donation twice records it once.
    \item \textbf{End-to-End Flow}: A 14-step script runs the full flow against a running server --- patient and donor sign-in, location, SOS, live alert over the WebSocket, accept, patient notified, donation confirmed --- and all 14 steps pass.
\end{itemize}
```

## C37 · 5.3 ML results: real numbers for all four models
**Where:** Chapter 5, Machine Learning Model Performance: both old tables. They are replaced by four tables.

**FIND:**
```latex
\subsection{Hemoglobin Regression Model}

\begin{table}[H]
\caption{Hemoglobin Regression Model Performance}
\label{tab:hb_model}
\centering
\renewcommand{\arraystretch}{1.2}

\begin{tabular}{lcc}
\toprule
\textbf{Metric} & \textbf{Training Set} & \textbf{Validation Set} \\
\midrule
RMSE (Root Mean Squared Error) & 0.4629 & 0.9390 \\
MAE (Mean Absolute Error)      & 0.0509 & 0.2466 \\
$R^2$ Score                    & 0.9874 & 0.8453 \\
\bottomrule
\end{tabular}
\end{table}

% \noindent\textit{NOTE FOR STUDENT: Replace the placeholder values above with actual model
% evaluation metrics from your training run.}

\subsection{Anemia Classification Model}

\begin{table}[H]
\caption{Anemia Classification Model Performance}
\label{tab:anemia_model}
\centering
\renewcommand{\arraystretch}{1.2}

\begin{tabular}{lcc}
\toprule
\textbf{Metric} & \textbf{Training Set} & \textbf{Validation Set} \\
\midrule
Overall Accuracy        & 1.0000 & 0.9883 \\
Macro F1-Score          & 1.0000 & 0.9732 \\
Precision (Macro Avg)   & 1.0000 & 0.9583 \\
Recall (Macro Avg)      & 1.0000 & 0.9929 \\
\bottomrule
\end{tabular}
\end{table}
```
**REPLACE WITH:**
```latex
All models were evaluated on a held-out 20\% test set that was never used for training (random seed
42; stratified for the classifiers).

\subsection{Hemoglobin Estimation Model}

\begin{table}[H]
\caption{Hemoglobin Estimation Model Performance (364 records)}
\label{tab:hb_model}
\centering
\renewcommand{\arraystretch}{1.2}
\begin{tabular}{lcc}
\toprule
\textbf{Metric} & \textbf{Training Set (291)} & \textbf{Test Set (73)} \\
\midrule
RMSE (g/dL)  & 0.0127 & 0.5801 \\
MAE (g/dL)   & 0.0087 & 0.3709 \\
$R^2$ Score  & 1.0000 & 0.9372 \\
\bottomrule
\end{tabular}
\end{table}

On unseen reports the model estimates hemoglobin within 0.37~g/dL on average. This is better than the
minor project's model (validation $R^2$ 0.8453, RMSE 0.9390), mainly because two more inputs (total
leukocyte count and platelets) were added. The near-perfect training score shows that the model fits
its small training set very closely, so its test score is the figure to rely on.

\subsection{Anemia Type Classification Model}

\begin{table}[H]
\caption[Anemia Type Classification Model Performance]{Anemia Type Classification Model Performance (9 classes, 1,281 records)}
\label{tab:anemia_model}
\centering
\renewcommand{\arraystretch}{1.2}
\begin{tabular}{lcc}
\toprule
\textbf{Metric} & \textbf{Training Set (1,024)} & \textbf{Test Set (257)} \\
\midrule
Overall Accuracy        & 1.0000 & 0.9883 \\
Macro F1-Score          & 1.0000 & 0.9325 \\
Precision (Macro Avg)   & 1.0000 & 0.9635 \\
Recall (Macro Avg)      & 1.0000 & 0.9228 \\
\bottomrule
\end{tabular}
\end{table}

Overall accuracy is high, but the macro-averaged recall (0.92) is lower, because a few of the nine
classes have only a handful of test samples and a single mistake there weighs heavily.

\subsection{Anemia Detection Model}

\begin{table}[H]
\caption{Anemia Detection Model Performance (1,421 records)}
\label{tab:binary_model}
\centering
\renewcommand{\arraystretch}{1.2}
\begin{tabular}{lcc}
\toprule
\textbf{Metric} & \textbf{Training Set (1,136)} & \textbf{Test Set (285)} \\
\midrule
Accuracy / F1 / Precision / Recall & 1.0000 & 1.0000 \\
\bottomrule
\end{tabular}
\end{table}

The perfect score is expected rather than remarkable: hemoglobin is one of the inputs, and anemia is
defined by a hemoglobin threshold, so the model effectively learns that rule.

\subsection{Thalassemia Screening Model} % new

\begin{table}[H]
\caption[Thalassemia Screening Model Performance]{Thalassemia Screening Model Performance (13,025 HPLC-confirmed records)}
\label{tab:thal_model}
\centering
\renewcommand{\arraystretch}{1.2}
\begin{tabular}{lc}
\toprule
\textbf{Metric (test set, 2,605 records)} & \textbf{Value} \\
\midrule
Screening sensitivity (abnormal correctly flagged), threshold 0.2 & 0.8032 \\
Screening specificity (normal correctly cleared), threshold 0.2   & 0.8115 \\
Four-group accuracy                                               & 0.8845 \\
Four-group macro F1-Score                                         & 0.4778 \\
\bottomrule
\end{tabular}
\end{table}

As a screen, the model flags about 80\% of abnormal samples while clearing about 81\% of normal ones,
using only routine CBC values. Telling the three abnormal groups apart is much harder (macro F1 0.48),
because the dataset is about 90\% normal and the ``Other variant'' group has only 86 records. This is
why the result is presented as ``refer for HPLC testing'' and not as a diagnosis.
```

## C38 · 5.4 System Testing: the real test suite
**Where:** Chapter 5, System Testing

**FIND:**
```latex
The platform was subjected to three levels of testing:

\begin{itemize}
    \item \textbf{Unit Testing}: We used Jest to test individual API endpoints related to user authentication, SOS generation, and donor identification. Along with standard scenarios, we ensured correct handling of edge cases such as invalid tokens, mismatched blood groups, and SOS requests that had already been accepted.
    \item \textbf{Integration Testing}: We conducted end-to-end testing by simulating multiple browser sessions simultaneously, validating the complete workflow from client-side SOS activation to real-time notification of blood donation centers via Socket.io. This ensured seamless communication and proper system behavior across all integrated components.
\end{itemize}
```
**REPLACE WITH:**
```latex
The platform was tested at four levels:

\begin{table}[H]
\caption{Test Summary}
\label{tab:tests}
\centering
\renewcommand{\arraystretch}{1.2}
\begin{tabular}{|p{4.2cm}|c|p{7.5cm}|}
\hline
\textbf{Test set} & \textbf{Checks} & \textbf{What it covers} \\
\hline
Automated API tests (Jest + Supertest, 9 suites) & 151 & Sign-in and sessions, role access on every API route, public SOS, donation confirmation, donor scoring, nearby donors, directions, push notifications, SOS messages \\
\hline
Security probes & 41 & Forged and outdated tokens; logout and signing out other devices; socket-ticket rules; attempts to gain admin rights (through headers, query, profile, or sign-up); password change; account lockout \\
\hline
End-to-end SOS flow & 14 & The full flow from SOS to confirmed donation against a running server \\
\hline
Web smoke checks & 7 & Backend and database up; AI models load and predict; patient and donor sign in and open their dashboards; an SOS without a location is refused; a blood request is saved; the WebSocket connects with a ticket \\
\hline
\end{tabular}
\end{table}

\begin{itemize}
    \item \textbf{Access-control inventory}: One test lists every route in the backend and checks it against the list of roles allowed to use it. A new route without a deliberate access rule makes the test fail, so no endpoint can be left unprotected by mistake.
    \item \textbf{Static checks}: TypeScript type checking and linting pass with no errors on the website, the mobile app, and the backend, and the mobile app builds for Android, iOS, and web.
    \item \textbf{Device testing}: The mobile app was run on a real Android phone with Expo Go, for both donor and patient accounts. Problems found this way were fixed and re-tested: a notification-setup crash in Expo Go, a misleading setup notice, and a double-tap on ``Donation received''.
\end{itemize}
```

## C39 · 6.1 Conclusion
**Where:** Chapter 6, Conclusion: from the second paragraph to the end of the list of achievements

**FIND:**
```latex
The platform presents very strong evidence that real-time WebSocket communication (Socket. io), predictive machine learning (XGBoost), large language model integration (OpenAI GPT-3.5), and a decoupled microservices architecture (Next. js, Node. js, Python/Flask, MongoDB) can be combined into a well-coordinated, scalable, and meaningful healthcare application.

The key achievements of the project are:

\begin{itemize}
    \item A real-time SOS system that is capable of identifying a patient's emergency situation and locating suitable, available donors for them in less than 300 milliseconds.
    \item A predictive health analytics component that project hemoglobin levels, classifies types of anemia using CBC parameters with the help of a predictive model, thus assisting in proactive patient management.
    \item Conversational AI assistant which offers instant, contextual support to the patients while they are on platform.
    \item Secure, role-based, multi-dashboard architecture which caters to patients, donors as well as administrators from one single integrated platform.
\end{itemize}
```
**REPLACE WITH:**
```latex
The project shows that real-time WebSocket communication (Socket.io), machine learning (XGBoost),
language-model assistance, and a service-based architecture (Next.js, React Native, Node.js,
Python/Flask, MongoDB) can be combined into one coherent healthcare platform that works on both the
web and mobile phones.

The key achievements of the project are:

\begin{itemize}
    \item A real-time SOS system that finds available, compatible, eligible donors near the patient, ranks them, alerts them instantly, and guarantees that exactly one donor is accepted.
    \item A cross-platform mobile application for Android and iOS that shares one backend and one set of types with the website.
    \item Alerts that reach donors even when their app is closed (push, e-mail, SMS), with every delivery logged and unanswered requests escalated automatically.
    \item Live location, maps, and road routing that show patients the donors near them and show donors how to reach the patient.
    \item Four ML models for anemia detection, anemia type, hemoglobin estimation (test $R^2$ 0.937), and thalassemia screening (sensitivity 0.80, specificity 0.81).
    \item An AI assistant that keeps answering even when no external language model is available.
    \item Secure, revocable sessions and role-based access, verified by 151 automated tests and 41 security probes.
\end{itemize}
```

## C40 · 6.2 Limitations: remove solved ones, add current ones
**Where:** Chapter 6, Limitations, the list.
SMS, maps and mobile are now done, so they are no longer limitations.

**FIND:**
```latex
    \item \textbf{Limited Dataset Generalization}: Machine learning models are first trained on benchmark datasets, but to achieve the best results in terms of real-world accuracy and reliability, they may have to be retrained on clinical data of the particular region (e.g. Indian population datasets).

    \item \textbf{Manual Data Entry Dependency}: At the moment, the platform relies on manual entry of CBC parameters only, which may result in user errors and loss of effectiveness. The feature for automated data extraction from lab reports has not been rolled out yet.

    \item \textbf{Absence of Offline Notification Channels}: As of now, there is no link between the system and external communication channels such as SMS or WhatsApp, which is why donors who are not actively logged in cannot be contacted by the system.

    \item \textbf{Incomplete Geospatial Visualization}: Even though the system does proximity-based matching of donors in the database, it still lacks an administrator interface that displays real-time geospatial visualizations.
```
**REPLACE WITH:**
```latex
    \item \textbf{Limited Dataset Generalization}: Only the thalassemia screening model is trained on Indian patient data. The anemia and hemoglobin models are trained on public benchmark datasets and small samples (as few as 364 records), so they should be retrained and validated on larger clinical data from Indian hospitals.

    \item \textbf{Estimates, Not Forecasts}: The hemoglobin model estimates the current value from the other CBC values; it does not forecast future hemoglobin. The next transfusion date is predicted only from the patient's own transfusion history.

    \item \textbf{Manual Data Entry}: CBC values are still typed in by hand, which can introduce errors. Reading values automatically from lab reports is not yet available.

    \item \textbf{Push Notifications Need an Installed Build}: Push alerts work only in a development or store build of the app, not in the Expo Go test app, and the app has not yet been published on the Play Store or App Store.

    \item \textbf{No In-App Chat}: After a donor accepts, the patient and donor contact each other by phone; there is no chat inside the app.

    \item \textbf{No Administrator Live Map}: Patients and donors have maps, but administrators do not yet have a live map of all donors and open requests.
```

## C41 · 6.3 Future Scope: updated list
**Where:** Chapter 6, Future Scope, the numbered list.
In the MINOR report, item 6 had the federated-learning paragraph pasted under the mobile heading by mistake.

**FIND:**
```latex
    \item \textbf{Omnichannel Notification System (WhatsApp/SMS Integration)}: Implement a robust real-time notification system with the assistance of Twilio APIs that can send SOS alert messages to users via WhatsApp and SMS channels. It will definitely be a medium of communication for users, giving them a chance to reach out donors effectively and take prompt actions even if they are not on the platform.

    \vspace{0.5cm}
    \item \textbf{Real-Time Geospatial Intelligence Dashboard}: Launch a dynamic administrative control panel using geolocation capabilities to locate blood donors who are spread across regions. It will display along with visual tools the live locations of donors, ongoing SOS requests, and nearby blood banks bringing operational processes a step closer to time decision-making and thus makes the execution of these plans more effective besides facilitating quicker decision-making.

    \item \textbf{Enhanced Predictive Modeling with Clinical Biomarkers}: Enhance current monthly trends of Hb level prediction model with emerging of feature of clinical blood indices viz serum ferritin, total iron binding capacity, and other parameters that could be further explored to facilitate long term Hb level prediction.

    \item \textbf{Federated Learning for Privacy-Preserving AI}:With federated learning methods different hospitals are able to collaborate on training a common model while patient data stays at their respective locations. Along with ensuring data privacy this method also improves the overall model performance.

    \item \textbf{Cross-Platform Mobile Application Development}: In order to comply with the data protection laws, federated learning frameworks are one option where the training can be done on the device of each user thus the data never leaves their device, as opposed to centralized learning.
```
**REPLACE WITH:**
```latex
    \item \textbf{App Store Release}: Build signed Android and iOS releases with Expo Application Services (EAS) and publish them on the Play Store and App Store, so that push notifications work for every user.

    \item \textbf{Real-Time Geospatial Intelligence Dashboard}: Give administrators a live map of donors, open SOS requests, and nearby blood banks across regions, to support faster decisions.

    \item \textbf{In-App Patient--Donor Chat}: Let the patient and the accepting donor message each other inside the app, without sharing phone numbers.

    \item \textbf{Enhanced Predictive Modeling with Clinical Biomarkers}: Add serum ferritin, total iron-binding capacity, and the patient's hemoglobin history over time, so that the model can forecast when hemoglobin will fall below a safe level.

    \item \textbf{Federated Learning for Privacy-Preserving AI}: Let several hospitals train a shared model together while each hospital's patient data stays on its own servers, improving accuracy without moving patient records.

    \item \textbf{Blood-Bank Integration and Regional Languages}: Show blood-bank stock from e-RaktKosh~\cite{eraktkosh} alongside donors, and offer the app in Hindi and other regional languages.
```

## C42 · References: update old entries, add new ones
**Where:** Bibliography, from the Next.js entry to the end of the Blood Warriors entry.
- **Updated:** Next.js 15 → 16, and GPT-3.5 → the OpenAI API.
- **Removed:** the RAG paper, which is never cited.
- **Added:** every source the new text cites.

**FIND:**
```latex
\bibitem{nextjs}
Vercel Inc.,
\textit{Next.js 15 Documentation}, 2024.
[Online]. Available: \url{https://nextjs.org/docs}

\bibitem{openai}
OpenAI,
\textit{GPT-3.5 Turbo API Documentation}, 2023.
[Online]. Available: \url{https://platform.openai.com/docs/}
```
**REPLACE WITH:**
```latex
\bibitem{nextjs}
Vercel Inc.,
\textit{Next.js 16 Documentation}, 2026.
[Online]. Available: \url{https://nextjs.org/docs}

\bibitem{openai}
OpenAI,
\textit{OpenAI API Reference: Chat Completions}, 2026.
[Online]. Available: \url{https://platform.openai.com/docs/api-reference}
```

## C43 · References: remove RAG, add the new sources
**Where:** Bibliography, the RAG entry and the last entry

**FIND:**
```latex
\bibitem{lewis2020}
P. Lewis et al.,
``Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks,''
in \textit{Advances in Neural Information Processing Systems}, vol.\ 33, 2020.

\bibitem{bloodwarriors}
Blood Warriors Foundation,
\textit{Blood Bridge Initiative}, 2024.
[Online]. Available: \url{https://bloodwarriors.in}
```
**REPLACE WITH:**
```latex
\bibitem{bloodwarriors}
Blood Warriors Foundation,
\textit{Blood Bridge Initiative}, 2024.
[Online]. Available: \url{https://bloodwarriors.in}

\bibitem{reactnative}
Meta Platforms, Inc.,
\textit{React Native Documentation}, 2026.
[Online]. Available: \url{https://reactnative.dev/docs/getting-started}

\bibitem{expo}
Expo,
\textit{Expo Documentation (SDK 58)}, 2026.
[Online]. Available: \url{https://docs.expo.dev}

\bibitem{expopush}
Expo,
``Push Notifications Overview,''
\textit{Expo Documentation}, 2026.
[Online]. Available: \url{https://docs.expo.dev/push-notifications/overview/}

\bibitem{fcm}
Google,
\textit{Firebase Cloud Messaging Documentation}, 2026.
[Online]. Available: \url{https://firebase.google.com/docs/cloud-messaging}

\bibitem{leaflet}
V. Agafonkin et al.,
\textit{Leaflet: an open-source JavaScript library for interactive maps}, 2026.
[Online]. Available: \url{https://leafletjs.com}

\bibitem{osm}
OpenStreetMap contributors,
\textit{OpenStreetMap}, 2026.
[Online]. Available: \url{https://www.openstreetmap.org}

\bibitem{osrm2011}
D. Luxen and C. Vetter,
``Real-time routing with OpenStreetMap data,''
in \textit{Proc.\ 19th ACM SIGSPATIAL International Conference on Advances in Geographic Information
Systems}, 2011, pp.\ 513--516.

\bibitem{mongogeo}
MongoDB, Inc.,
``Geospatial Queries,''
\textit{MongoDB Documentation}, 2026.
[Online]. Available: \url{https://www.mongodb.com/docs/manual/geospatial-queries/}

\bibitem{jwt}
M. Jones, J. Bradley, and N. Sakimura,
``JSON Web Token (JWT),''
RFC 7519, Internet Engineering Task Force, 2015.

\bibitem{owasp}
OWASP Foundation,
\textit{OWASP Cheat Sheet Series: Authentication and Session Management}, 2026.
[Online]. Available: \url{https://cheatsheetseries.owasp.org}

% TODO: add one entry for each dataset used to train the models (backend/ml-data):
%   anemia.csv, diagnosed_cbc_data_v4.csv, "CBC data_for_meandeley_csv.csv", hplc_thalassemia.csv
% with the name of the dataset, its author or publisher, and where it was downloaded from.
```
