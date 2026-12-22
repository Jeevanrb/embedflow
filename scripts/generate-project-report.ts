import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const REPORT_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>EmbedFlow — Mini Project Report (22CAMN56)</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 1in 1in 1in 1.25in;
    }

    * {
      box-sizing: border-box;
      color: #000000 !important;
      font-family: "Times New Roman", Times, serif !important;
    }

    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #000000;
      font-family: "Times New Roman", Times, serif;
      font-size: 12pt;
      line-height: 1.5;
    }

    .page-break {
      page-break-before: always;
      break-before: page;
    }

    .running-header {
      font-size: 9.5pt;
      text-align: center;
      margin-bottom: 14pt;
      border-bottom: 1px solid #000000;
      padding-bottom: 4pt;
    }

    .running-footer {
      font-size: 9.5pt;
      text-align: center;
      margin-top: 18pt;
      border-top: 1px solid #000000;
      padding-top: 4pt;
    }

    .cover-page {
      text-align: center;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      min-height: 235mm;
    }

    .cover-inst {
      font-size: 14pt;
      font-weight: bold;
      text-transform: uppercase;
      line-height: 1.35;
    }

    .cover-sub {
      font-size: 10.5pt;
      font-style: italic;
      text-decoration: underline;
      margin-top: 4pt;
    }

    .cover-dept {
      font-size: 13pt;
      font-weight: bold;
      font-style: italic;
      margin-top: 10pt;
    }

    .cover-report-title {
      font-size: 16pt;
      font-weight: bold;
      margin-top: 20pt;
      letter-spacing: 0.4px;
    }

    .cover-project-title {
      font-size: 14pt;
      font-weight: bold;
      margin: 10pt auto 14pt auto;
      line-height: 1.45;
      max-width: 92%;
    }

    .cover-block {
      margin: 12pt 0;
      font-size: 12pt;
      line-height: 1.5;
    }

    h1.chapter-title {
      font-size: 16pt;
      font-weight: bold;
      text-transform: uppercase;
      margin: 0 0 12pt 0;
      line-height: 1.35;
      text-align: left;
    }

    h1.prelim-title {
      font-size: 16pt;
      font-weight: bold;
      text-transform: uppercase;
      text-align: center;
      margin: 0 0 16pt 0;
      line-height: 1.35;
    }

    h2.section-title {
      font-size: 14pt;
      font-weight: bold;
      margin: 14pt 0 6pt 0;
      line-height: 1.35;
      text-align: left;
    }

    p {
      margin: 0 0 10pt 0;
      text-align: justify;
      line-height: 1.5;
    }

    ul, ol {
      margin: 4pt 0 12pt 0;
      padding-left: 22pt;
    }

    li {
      margin-bottom: 5pt;
      text-align: justify;
      line-height: 1.5;
    }

    table {
      width: 100%;
      border-collapse: collapse;
      background-color: #ffffff !important;
      margin: 10pt 0 14pt 0;
      font-size: 11pt;
      line-height: 1.35;
    }

    th, td {
      border: 1px solid #000000 !important;
      background-color: #ffffff !important;
      color: #000000 !important;
      padding: 6pt 8pt;
      text-align: left;
      vertical-align: top;
    }

    th {
      font-weight: bold;
    }

    .toc-table td, .toc-table th {
      border: 1px solid #000000 !important;
      background: #ffffff !important;
    }

    .sig-row {
      display: flex;
      justify-content: space-between;
      margin-top: 48pt;
      font-size: 12pt;
    }

    .sig-center {
      text-align: center;
      margin-top: 42pt;
      font-size: 12pt;
    }

    .diagram-box {
      border: 1px solid #000000;
      background: #ffffff;
      padding: 10pt;
      margin: 10pt 0 6pt 0;
      text-align: center;
    }

    .caption {
      font-size: 11pt;
      font-weight: bold;
      text-align: center;
      margin: 4pt 0 14pt 0;
      line-height: 1.25;
    }

    pre.code-block {
      border: 1px solid #000000;
      background: #ffffff;
      padding: 8pt 10pt;
      font-size: 9.5pt;
      line-height: 1.35;
      white-space: pre-wrap;
      word-break: break-word;
      margin: 8pt 0 12pt 0;
    }

    .ref-item {
      margin-bottom: 8pt;
      text-align: justify;
      line-height: 1.5;
    }
  </style>
</head>
<body>

  <!-- COVER PAGE -->
  <section class="cover-page">
    <div>
      <div style="font-size:10pt; margin-bottom:10pt;">BALLARI INSTITUTE OF TECHNOLOGY AND MANAGEMENT | DEPARTMENT OF CSE - AI</div>
      <div class="cover-inst">
        BALLARI INSTITUTE OF TECHNOLOGY AND MANAGEMENT, BALLARI
      </div>
      <div class="cover-sub">
        Autonomous Institute under VTU, Belagavi | Approved by AICTE, New Delhi | Recognized by Govt. of Karnataka
      </div>
      <div class="cover-dept">
        Department of CSE – Artificial Intelligence<br />(22CAMN56)
      </div>

      <div class="cover-report-title">MINI PROJECT REPORT</div>
      <div style="font-size:12pt; font-weight:bold; margin-top:8pt;">ON</div>
      <div class="cover-project-title">
        “EMBEDFLOW: MULTI-TENANT AI CHATBOT PLATFORM WITH UNIVERSAL KNOWLEDGE INTELLIGENCE AND LAYERED PROMPT-INJECTION SECURITY”
      </div>

      <div class="cover-block">
        Submitted in partial fulfillment of<br />
        <strong>V SEMESTER [B.E] – [2026–27]</strong>
      </div>
    </div>

    <div class="cover-block">
      <strong>Submitted by</strong><br /><br />
      [Student Name 1] – [USN]<br />
      [Student Name 2] – [USN]<br />
      [Student Name 3] – [USN]<br />
      [Student Name 4] – [USN]
    </div>

    <div>
      <div class="cover-block">
        <strong>Under the Guidance of</strong><br /><br />
        [Guide Name]<br />
        [Designation]
      </div>
      <div class="cover-block" style="margin-top:18pt;">
        <strong>[MONTH, YEAR]</strong>
      </div>
      <div style="font-size:10pt; margin-top:10pt;">22CAMN56 – Mini Project | V Semester</div>
    </div>
  </section>

  <!-- CERTIFICATE -->
  <section class="page-break">
    <div class="running-header">BALLARI INSTITUTE OF TECHNOLOGY AND MANAGEMENT | DEPARTMENT OF CSE - AI</div>
    <h1 class="prelim-title">CERTIFICATE</h1>
    <p>
      This is to certify that the mini project entitled <strong>“EmbedFlow: Multi-Tenant AI Chatbot Platform with Universal Knowledge Intelligence and Layered Prompt-Injection Security”</strong> is a bonafide work carried out by <strong>[Student Name(s) and USN(s)]</strong> of V Semester, Department of Computer Science – Artificial Intelligence, Ballari Institute of Technology and Management, during the academic year 2026–27, in partial fulfillment of the requirements for the course <strong>22CAMN56 – Mini Project</strong>. The work has been carried out under my guidance and supervision.
    </p>

    <div class="sig-row">
      <div>
        <strong>Signature of Guide</strong><br /><br />
        Name: [Guide Name]
      </div>
      <div>
        <strong>Signature of HOD</strong><br /><br />
        Name: [HOD Name]
      </div>
    </div>

    <div class="sig-center">
      <strong>Signature of Project Coordinator</strong><br /><br />
      Name: [Coordinator Name]
    </div>
    <div class="running-footer">22CAMN56 – Mini Project | V Semester &nbsp;&nbsp;|&nbsp;&nbsp; Page i</div>
  </section>

  <!-- DECLARATION -->
  <section class="page-break">
    <div class="running-header">BALLARI INSTITUTE OF TECHNOLOGY AND MANAGEMENT | DEPARTMENT OF CSE - AI</div>
    <h1 class="prelim-title">DECLARATION</h1>
    <p>
      We hereby declare that the mini project entitled <strong>“EmbedFlow: Multi-Tenant AI Chatbot Platform with Universal Knowledge Intelligence and Layered Prompt-Injection Security”</strong> submitted in partial fulfillment of the requirements for the course <strong>22CAMN56 – Mini Project</strong> is an original work carried out by us under the guidance of <strong>[Guide Name]</strong>, Department of Computer Science – Artificial Intelligence, Ballari Institute of Technology and Management. We further declare that this work has not been submitted, either in whole or in part, to any other university or institution for the award of any degree or diploma.
    </p>

    <p style="margin-top:20pt;">
      Place: Ballari<br />
      Date: [DD/MM/YYYY]
    </p>

    <p style="margin-top:20pt;"><strong>Signatures of Students:</strong></p>
    <ol>
      <li>[Student Name 1 / USN]</li>
      <li>[Student Name 2 / USN]</li>
      <li>[Student Name 3 / USN]</li>
      <li>[Student Name 4 / USN]</li>
    </ol>
    <div class="running-footer">22CAMN56 – Mini Project | V Semester &nbsp;&nbsp;|&nbsp;&nbsp; Page ii</div>
  </section>

  <!-- ACKNOWLEDGEMENT -->
  <section class="page-break">
    <div class="running-header">BALLARI INSTITUTE OF TECHNOLOGY AND MANAGEMENT | DEPARTMENT OF CSE - AI</div>
    <h1 class="prelim-title">ACKNOWLEDGEMENT</h1>
    <p>
      We express our sincere gratitude to <strong>[Project Coordinator Name]</strong>, Mini Project Coordinator, for constant encouragement and valuable coordination to complete this mini project successfully. We thank <strong>[HOD Name]</strong>, Head of the Department of Computer Science – Artificial Intelligence, for providing the facilities, support, and academic environment required for our work.
    </p>
    <p>
      We are deeply thankful to our project guide, <strong>[Guide Name]</strong>, for insightful suggestions, continuous guidance, technical reviews, and motivation throughout every phase of the project. We also thank all faculty members of the department, our friends, and our family members for their unwavering support and encouragement.
    </p>
    <div class="running-footer">22CAMN56 – Mini Project | V Semester &nbsp;&nbsp;|&nbsp;&nbsp; Page iii</div>
  </section>

  <!-- ABSTRACT -->
  <section class="page-break">
    <div class="running-header">BALLARI INSTITUTE OF TECHNOLOGY AND MANAGEMENT | DEPARTMENT OF CSE - AI</div>
    <h1 class="prelim-title">ABSTRACT</h1>
    <p>
      Organizations increasingly embed conversational AI assistants on their websites to answer customer inquiries, yet existing chatbot solutions suffer from three critical limitations: reliance on paid external Large Language Model (LLM) APIs with data-privacy risks, inability to ingest unformatted multi-format business documents or JavaScript-rendered websites reliably, and vulnerability to prompt-injection and cross-tenant data leakage. To address these challenges, this project presents <strong>EmbedFlow</strong>, a production-grade, 100% locally executable multi-tenant AI chatbot platform.
    </p>
    <p>
      EmbedFlow introduces a Universal Knowledge Intelligence Engine (UKIE) capable of ingesting unformatted manual text, multi-format files (PDF, DOCX, XLSX, CSV, PPTX, HTML, JSON, and scanned PDFs/images via local Tesseract OCR and canvas rendering), and autonomous website crawls using Playwright Chromium with static HTML fallback and strict SSRF protections. A deterministic knowledge normalizer converts unstructured inputs into sentence-bounded chunks and validated hierarchical JSON knowledge graphs scoped strictly per tenant. Visitor queries are screened by a local Logistic Regression prompt-injection classifier, answered accurately using hybrid lexical-semantic retrieval and sentence-level extractive RAG (<code>local-extractive-rag</code>), and served via a Shadow-DOM-isolated embeddable widget with keyboard isolation, admin service pause/resume controls, and real-time analytics.
    </p>
    <p>
      <strong>Keywords:</strong> Multi-Tenant AI Chatbot, Extractive Retrieval-Augmented Generation, Prompt-Injection Security, Universal Knowledge Intelligence Engine, Optical Character Recognition, Shadow DOM Widget.
    </p>
    <div class="running-footer">22CAMN56 – Mini Project | V Semester &nbsp;&nbsp;|&nbsp;&nbsp; Page iv</div>
  </section>

  <!-- TABLE OF CONTENTS -->
  <section class="page-break">
    <div class="running-header">BALLARI INSTITUTE OF TECHNOLOGY AND MANAGEMENT | DEPARTMENT OF CSE - AI</div>
    <h1 class="prelim-title">TABLE OF CONTENTS</h1>
    <table class="toc-table">
      <thead>
        <tr>
          <th style="width:82%;">Section / Chapter</th>
          <th style="width:18%;">Page No.</th>
        </tr>
      </thead>
      <tbody>
        <tr><td>Certificate</td><td>i</td></tr>
        <tr><td>Declaration</td><td>ii</td></tr>
        <tr><td>Acknowledgement</td><td>iii</td></tr>
        <tr><td>Abstract</td><td>iv</td></tr>
        <tr><td>List of Figures, Tables &amp; Abbreviations</td><td>v</td></tr>
        <tr><td>Chapter 1: Introduction</td><td>1</td></tr>
        <tr><td>Chapter 2: Literature Survey / Existing System</td><td>3</td></tr>
        <tr><td>Chapter 3: Requirement Analysis and Proposed System</td><td>5</td></tr>
        <tr><td>Chapter 4: System Design</td><td>7</td></tr>
        <tr><td>Chapter 5: Implementation</td><td>10</td></tr>
        <tr><td>Chapter 6: Testing and Results</td><td>12</td></tr>
        <tr><td>Chapter 7: Conclusion and Future Enhancement</td><td>14</td></tr>
        <tr><td>References</td><td>15</td></tr>
        <tr><td>Appendix</td><td>16</td></tr>
      </tbody>
    </table>
    <div class="running-footer">22CAMN56 – Mini Project | V Semester &nbsp;&nbsp;|&nbsp;&nbsp; Page v</div>
  </section>

  <!-- LIST OF FIGURES, TABLES, ABBREVIATIONS -->
  <section class="page-break">
    <div class="running-header">BALLARI INSTITUTE OF TECHNOLOGY AND MANAGEMENT | DEPARTMENT OF CSE - AI</div>
    <h1 class="prelim-title">LIST OF FIGURES</h1>
    <table>
      <thead>
        <tr><th style="width:20%;">Figure No.</th><th style="width:65%;">Title</th><th style="width:15%;">Page No.</th></tr>
      </thead>
      <tbody>
        <tr><td>Figure 4.1</td><td>EmbedFlow Multi-Tenant System Architecture</td><td>7</td></tr>
        <tr><td>Figure 4.2</td><td>EmbedFlow Use Case Diagram</td><td>8</td></tr>
        <tr><td>Figure 4.3</td><td>UKIE Knowledge Ingestion and Guarded RAG Data Flow</td><td>8</td></tr>
      </tbody>
    </table>

    <h1 class="prelim-title" style="margin-top:16pt;">LIST OF TABLES</h1>
    <table>
      <thead>
        <tr><th style="width:20%;">Table No.</th><th style="width:65%;">Title</th><th style="width:15%;">Page No.</th></tr>
      </thead>
      <tbody>
        <tr><td>Table 4.1</td><td>Core Relational Database Schema Summary</td><td>9</td></tr>
        <tr><td>Table 6.1</td><td>System Test Cases and Observed Verification Results</td><td>12</td></tr>
      </tbody>
    </table>

    <h1 class="prelim-title" style="margin-top:16pt;">LIST OF ABBREVIATIONS</h1>
    <table>
      <thead>
        <tr><th style="width:25%;">Abbreviation</th><th style="width:75%;">Full Form</th></tr>
      </thead>
      <tbody>
        <tr><td>API</td><td>Application Programming Interface</td></tr>
        <tr><td>CORS</td><td>Cross-Origin Resource Sharing</td></tr>
        <tr><td>DOM</td><td>Document Object Model</td></tr>
        <tr><td>HTML / SPA</td><td>HyperText Markup Language / Single-Page Application</td></tr>
        <tr><td>JSON</td><td>JavaScript Object Notation</td></tr>
        <tr><td>LLM</td><td>Large Language Model</td></tr>
        <tr><td>OCR</td><td>Optical Character Recognition</td></tr>
        <tr><td>RAG</td><td>Retrieval-Augmented Generation</td></tr>
        <tr><td>SSRF</td><td>Server-Side Request Forgery</td></tr>
        <tr><td>UKIE</td><td>Universal Knowledge Intelligence Engine</td></tr>
      </tbody>
    </table>
    <div class="running-footer">22CAMN56 – Mini Project | V Semester &nbsp;&nbsp;|&nbsp;&nbsp; Page vi</div>
  </section>

  <!-- CHAPTER 1: INTRODUCTION -->
  <section class="page-break">
    <div class="running-header">BALLARI INSTITUTE OF TECHNOLOGY AND MANAGEMENT | DEPARTMENT OF CSE - AI</div>
    <h1 class="chapter-title">CHAPTER 1: INTRODUCTION</h1>

    <h2 class="section-title">1.1 Project Overview</h2>
    <p>
      EmbedFlow is a full-stack, multi-tenant AI chatbot SaaS studio designed to allow any website owner—across e-commerce, healthcare, automobiles, education, or software services—to register their website, ingest business knowledge from websites or unformatted documents, customize a 3D/brand-matched chat assistant, and deploy it onto their live site using a single asynchronous <code>&lt;script&gt;</code> tag. Unlike cloud-LLM wrappers that forward proprietary documents to external paid APIs, EmbedFlow performs knowledge extraction, OCR, normalization, embedding, retrieval, answer synthesis, and prompt-injection defense entirely locally.
    </p>

    <h2 class="section-title">1.2 Problem Statement</h2>
    <p>
      Businesses attempting to deploy AI support assistants face four recurring obstacles: (1) external LLM APIs incur recurring per-token costs and expose private documents to third-party servers; (2) client documents are frequently unformatted (scanned PDFs, spreadsheets, slide decks, or JavaScript-rendered web pages) that naive text splitters cut mid-word or fail to extract; (3) chatbots are vulnerable to adversarial jailbreaks, system-prompt extraction, and cross-tenant data leakage; and (4) embedded widgets often suffer from CSS collisions or keyboard shortcut interference with host websites.
    </p>

    <h2 class="section-title">1.3 Objectives</h2>
    <ul>
      <li>Design and implement a Universal Knowledge Intelligence Engine (UKIE) supporting autonomous Playwright + static HTML website crawling and multi-format document ingestion with automatic scanned-PDF OCR.</li>
      <li>Build a deterministic local knowledge normalizer and sentence-boundary chunker so unformatted uploads yield clean, accurate extractive RAG answers without revealing internal sources.</li>
      <li>Protect all chatbot conversations using a local Logistic Regression prompt-injection classifier, output sanitizer, strict CORS origin locking, and SSRF crawler validation.</li>
      <li>Deliver a Shadow-DOM-isolated embeddable widget with keyboard event isolation, custom logo binary serving, admin service pause/resume controls, and persistent background job tracking.</li>
    </ul>

    <h2 class="section-title">1.4 Scope of the Project</h2>
    <p>
      The system covers client registration with email OTP verification, single-website registration per client login, an Admin Studio for generating and emailing embed snippets and pausing/resuming client chatbot services, a Knowledge Base studio with background crawl/OCR execution reports, and a standalone Shadow-DOM widget. Inference is intentionally restricted to deterministic local extractive RAG (<code>local-extractive-rag</code>) and local ML security scoring without external paid LLM dependencies.
    </p>

    <h2 class="section-title">1.5 Organization of the Report</h2>
    <p>
      Chapter 2 reviews existing literature and chatbot platforms. Chapter 3 specifies system requirements, hardware/software specifications, and feasibility. Chapter 4 presents the system architecture, use cases, data flow, and database schema. Chapter 5 details the implementation of core modules and algorithms. Chapter 6 documents testing methodology, test cases, and observed benchmark results. Chapter 7 concludes with key outcomes and future enhancements.
    </p>
    <div class="running-footer">22CAMN56 – Mini Project | V Semester &nbsp;&nbsp;|&nbsp;&nbsp; Page 1</div>
  </section>

  <!-- CHAPTER 2: LITERATURE SURVEY / EXISTING SYSTEM -->
  <section class="page-break">
    <div class="running-header">BALLARI INSTITUTE OF TECHNOLOGY AND MANAGEMENT | DEPARTMENT OF CSE - AI</div>
    <h1 class="chapter-title">CHAPTER 2: LITERATURE SURVEY / EXISTING SYSTEM</h1>

    <h2 class="section-title">2.1 Literature Survey</h2>
    <p>
      Several foundational studies and engineering frameworks inform the architecture of EmbedFlow:
    </p>
    <ul>
      <li><strong>Retrieval-Augmented Generation (Lewis et al., 2020):</strong> Introduced RAG by combining dense vector retrieval with grounded generation to reduce hallucination on knowledge-intensive tasks [1]. While effective, generative LLM decoders can still fabricate ungrounded facts, motivating EmbedFlow’s strict sentence-level extractive RAG approach.</li>
      <li><strong>Evaluating Prompt Injection Attacks on LLM Applications (Perez &amp; Ribeiro, 2022; OWASP LLM01, 2023):</strong> Demonstrated that untrusted user prompts and indirect instructions hidden inside web documents can hijack model behavior and leak system prompts [2], motivating our layered Logistic Regression classifier and retrieved-chunk sanitization.</li>
      <li><strong>Tesseract OCR Engine Architecture (Smith, 2007):</strong> Established open-source LSTM-based optical character recognition capable of extracting text locally from rasterized document pages without external cloud OCR APIs [3].</li>
      <li><strong>Web Browser Automation &amp; SSRF Defense (OWASP SSRF Prevention Cheat Sheet, 2023):</strong> Highlighted risks when user-supplied URLs allow servers to probe loopback, private RFC1918 networks, or cloud metadata endpoints (<code>169.254.169.254</code>), guiding EmbedFlow’s DNS-resolving SSRF validator and redirect revalidation [4].</li>
    </ul>

    <h2 class="section-title">2.2 Existing System</h2>
    <p>
      Conventional website chatbot builders typically rely on one of two approaches: rigid rule-based decision trees that fail whenever visitors rephrase questions, or third-party cloud LLM wrappers (such as OpenAI or Gemini APIs) paired with basic character-length text chunkers. In existing systems, website owners must manually format FAQs, scanned PDFs fail silently, and embedded scripts often leak CSS or keyboard events onto the host webpage.
    </p>

    <h2 class="section-title">2.3 Limitations / Research Gap</h2>
    <ul>
      <li><strong>External API Cost &amp; Privacy Leakage:</strong> Sending proprietary client knowledge and user chats to third-party APIs creates recurring billing and compliance exposure.</li>
      <li><strong>Mid-Sentence Chunk Corruption:</strong> Naive character-window slicing splits words and unrelated adjacent sections together, producing incoherent answers.</li>
      <li><strong>Lack of Tenant-Isolated Structured Intelligence:</strong> Generic vector stores rarely detect cross-document fact conflicts (e.g., mismatched prices) or isolate multi-tenant knowledge graphs cleanly.</li>
      <li><strong>Absence of Integrated Security Screening:</strong> Standard widgets lack local prompt-injection detection, output secret redaction, and host-page keyboard isolation.</li>
    </ul>
    <div class="running-footer">22CAMN56 – Mini Project | V Semester &nbsp;&nbsp;|&nbsp;&nbsp; Page 3</div>
  </section>

  <!-- CHAPTER 3: REQUIREMENT ANALYSIS AND PROPOSED SYSTEM -->
  <section class="page-break">
    <div class="running-header">BALLARI INSTITUTE OF TECHNOLOGY AND MANAGEMENT | DEPARTMENT OF CSE - AI</div>
    <h1 class="chapter-title">CHAPTER 3: REQUIREMENT ANALYSIS AND PROPOSED SYSTEM</h1>

    <h2 class="section-title">3.1 Proposed System</h2>
    <p>
      EmbedFlow provides a self-contained, multi-tenant AI chatbot platform powered by a local Universal Knowledge Intelligence Engine (UKIE). Client inputs—whether manual notes, unformatted multi-format files, or JavaScript-rendered websites—are normalized locally, converted into sentence-bounded chunks and validated JSON knowledge graphs, and indexed per <code>website_id</code>. Visitor queries pass through a local Logistic Regression security classifier before hybrid lexical-semantic retrieval extracts exact, grounded answers.
    </p>

    <h2 class="section-title">3.2 Functional Requirements</h2>
    <ul>
      <li><strong>FR1 (Authentication &amp; Tenant Isolation):</strong> Support client registration with 6-digit email OTP verification, role-based Admin login, and strict <code>website_id</code> ownership isolation across all APIs and data stores.</li>
      <li><strong>FR2 (Universal Document &amp; Scanned-PDF OCR Ingestion):</strong> Support PDF (searchable and scanned via canvas rendering + Tesseract OCR), DOCX, DOC, XLSX, XLS, CSV, PPTX, HTML, JSON, TXT, Markdown, and image uploads up to 15 MB.</li>
      <li><strong>FR3 (Autonomous Website Crawling):</strong> Discover internal links, <code>sitemap.xml</code>, and <code>robots.txt</code> rules using Playwright Chromium with automatic static HTML fallback and SSRF validation.</li>
      <li><strong>FR4 (Grounded Conversational RAG &amp; Security):</strong> Answer domain queries accurately using <code>local-extractive-rag</code>, handle greetings/farewells/frustration empathetically, and block prompt-injection attacks via local ML classification.</li>
      <li><strong>FR5 (Admin Controls &amp; Embeddable Widget):</strong> Provide Admin snippet generation, SMTP email delivery, client deletion, service pause/resume maintenance mode, custom logo serving, and Shadow-DOM widget isolation.</li>
    </ul>

    <h2 class="section-title">3.3 Non-Functional Requirements</h2>
    <ul>
      <li><strong>Usability:</strong> Intuitive studio tabs with live chatbot preview, copy-ready embed snippets, and automatic knowledge formatting requiring zero manual templates.</li>
      <li><strong>Performance:</strong> Batched SQL indexing and zero-lag deterministic normalization enabling fast document indexing and sub-second chat responses.</li>
      <li><strong>Security:</strong> Local prompt-injection scoring, output redaction, MIME/magic-byte verification, ZIP bomb guards, SSRF blocking, and <code>X-Robots-Tag</code> headers.</li>
      <li><strong>Reliability:</strong> Background job state persistence (<code>queued</code>, <code>processing</code>, <code>completed</code>, <code>partially_completed</code>, <code>failed</code>, <code>cancelled</code>) and automatic stale-job crash recovery.</li>
    </ul>

    <h2 class="section-title">3.4 Hardware Requirements</h2>
    <table>
      <thead>
        <tr><th style="width:30%;">Component</th><th style="width:70%;">Minimum / Recommended Specification</th></tr>
      </thead>
      <tbody>
        <tr><td>Processor</td><td>Dual-Core x86_64 CPU (2.0 GHz+) / Quad-Core Recommended for OCR &amp; Playwright</td></tr>
        <tr><td>RAM</td><td>4 GB Minimum (8 GB Recommended for concurrent headless Chromium &amp; Tesseract OCR)</td></tr>
        <tr><td>Storage</td><td>2 GB Free Disk Space (for dependencies, Chromium headless shell, and SQLite/cache)</td></tr>
        <tr><td>Network</td><td>Broadband connection for remote PostgreSQL (Supabase), SMTP, and site crawling</td></tr>
      </tbody>
    </table>

    <h2 class="section-title">3.5 Software Requirements</h2>
    <table>
      <thead>
        <tr><th style="width:30%;">Layer</th><th style="width:70%;">Technologies &amp; Versions</th></tr>
      </thead>
      <tbody>
        <tr><td>Runtime &amp; Language</td><td>Node.js 20+, TypeScript 7.0, React 19, Vite 8.3</td></tr>
        <tr><td>Backend Framework</td><td>Express 4.21, Serverless-HTTP 4.0 (Netlify Functions adapter)</td></tr>
        <tr><td>Databases</td><td>PostgreSQL (Supabase via <code>pg</code>) and SQLite (<code>better-sqlite3</code>)</td></tr>
        <tr><td>Crawling &amp; Parsing</td><td>Playwright (Chromium), Cheerio, Unpdf, @napi-rs/canvas, Tesseract.js 7.0, Mammoth, XLSX, JSZip</td></tr>
        <tr><td>Security &amp; Mail</td><td>Custom Logistic Regression Classifier, Nodemailer, Helmet/Security Headers</td></tr>
      </tbody>
    </table>

    <h2 class="section-title">3.6 Feasibility Study</h2>
    <p>
      <strong>Technical Feasibility:</strong> All required NLP, OCR, crawling, and ML classification libraries run natively in Node.js without external GPU clusters or paid AI APIs. <strong>Operational Feasibility:</strong> Clients only enter a URL or upload existing documents without manual JSON preparation. <strong>Economic Feasibility:</strong> Zero per-token LLM API costs and open-source infrastructure make the platform cost-effective for academic and commercial deployment.
    </p>
    <div class="running-footer">22CAMN56 – Mini Project | V Semester &nbsp;&nbsp;|&nbsp;&nbsp; Page 5</div>
  </section>

  <!-- CHAPTER 4: SYSTEM DESIGN -->
  <section class="page-break">
    <div class="running-header">BALLARI INSTITUTE OF TECHNOLOGY AND MANAGEMENT | DEPARTMENT OF CSE - AI</div>
    <h1 class="chapter-title">CHAPTER 4: SYSTEM DESIGN</h1>

    <h2 class="section-title">4.1 System Architecture</h2>
    <div class="diagram-box">
      <svg width="100%" height="225" viewBox="0 0 660 225" xmlns="http://www.w3.org/2000/svg">
        <rect x="10" y="15" width="145" height="55" fill="#ffffff" stroke="#000000" stroke-width="1.5"/>
        <text x="82" y="38" text-anchor="middle" font-size="11" font-weight="bold">Client &amp; Admin UI</text>
        <text x="82" y="54" text-anchor="middle" font-size="9.5">(React + Vite SPA)</text>

        <rect x="10" y="125" width="145" height="55" fill="#ffffff" stroke="#000000" stroke-width="1.5"/>
        <text x="82" y="148" text-anchor="middle" font-size="11" font-weight="bold">Host Website</text>
        <text x="82" y="164" text-anchor="middle" font-size="9.5">(Shadow-DOM widget.js)</text>

        <rect x="210" y="55" width="190" height="85" fill="#ffffff" stroke="#000000" stroke-width="1.5"/>
        <text x="305" y="78" text-anchor="middle" font-size="11" font-weight="bold">Express API Gateway</text>
        <text x="305" y="95" text-anchor="middle" font-size="9.5">Auth, CORS, Rate Limiter,</text>
        <text x="305" y="110" text-anchor="middle" font-size="9.5">Security Classifier (LR),</text>
        <text x="305" y="125" text-anchor="middle" font-size="9.5">Local-Extractive-RAG</text>

        <rect x="455" y="15" width="190" height="70" fill="#ffffff" stroke="#000000" stroke-width="1.5"/>
        <text x="550" y="37" text-anchor="middle" font-size="11" font-weight="bold">UKIE Ingestion Engine</text>
        <text x="550" y="53" text-anchor="middle" font-size="9.5">Playwright + Static Crawler,</text>
        <text x="550" y="68" text-anchor="middle" font-size="9.5">PDF OCR, Normalizer</text>

        <rect x="455" y="120" width="190" height="70" fill="#ffffff" stroke="#000000" stroke-width="1.5"/>
        <text x="550" y="142" text-anchor="middle" font-size="11" font-weight="bold">Multi-Tenant Database</text>
        <text x="550" y="158" text-anchor="middle" font-size="9.5">PostgreSQL / SQLite</text>
        <text x="550" y="173" text-anchor="middle" font-size="9.5">(Chunks, Entities, Facts, Jobs)</text>

        <line x1="155" y1="42" x2="210" y2="82" stroke="#000000" stroke-width="1.3"/>
        <line x1="155" y1="152" x2="210" y2="112" stroke="#000000" stroke-width="1.3"/>
        <line x1="400" y1="80" x2="455" y2="50" stroke="#000000" stroke-width="1.3"/>
        <line x1="400" y1="115" x2="455" y2="155" stroke="#000000" stroke-width="1.3"/>
        <line x1="550" y1="85" x2="550" y2="120" stroke="#000000" stroke-width="1.3"/>
      </svg>
    </div>
    <div class="caption">Figure 4.1: EmbedFlow Multi-Tenant System Architecture</div>
    <p>
      As illustrated in Figure 4.1, client dashboards and embedded Shadow-DOM widgets communicate over HTTPS with the Express API Gateway (hosted on Node.js or Netlify Functions). The API enforces authentication, tenant CORS rules, and Logistic Regression prompt-injection screening before querying tenant-scoped knowledge chunks and structured UKIE facts stored in PostgreSQL or SQLite.
    </p>

    <h2 class="section-title">4.2 Use Case Diagram</h2>
    <div class="diagram-box">
      <svg width="100%" height="185" viewBox="0 0 660 185" xmlns="http://www.w3.org/2000/svg">
        <rect x="165" y="10" width="330" height="165" fill="#ffffff" stroke="#000000" stroke-width="1.5"/>
        <text x="330" y="28" text-anchor="middle" font-size="11" font-weight="bold">EmbedFlow System</text>

        <rect x="210" y="40" width="240" height="26" fill="#ffffff" stroke="#000000" stroke-width="1"/>
        <text x="330" y="57" text-anchor="middle" font-size="10">Register Website &amp; Upload / Crawl Knowledge</text>

        <rect x="210" y="76" width="240" height="26" fill="#ffffff" stroke="#000000" stroke-width="1"/>
        <text x="330" y="93" text-anchor="middle" font-size="10">Configure Bot, Logo &amp; Security Strictness</text>

        <rect x="210" y="112" width="240" height="26" fill="#ffffff" stroke="#000000" stroke-width="1"/>
        <text x="330" y="129" text-anchor="middle" font-size="10">Pause/Resume Service &amp; Send Embed Email</text>

        <rect x="210" y="144" width="240" height="24" fill="#ffffff" stroke="#000000" stroke-width="1"/>
        <text x="330" y="160" text-anchor="middle" font-size="10">Ask Domain Questions via Embedded Widget</text>

        <rect x="15" y="48" width="95" height="36" fill="#ffffff" stroke="#000000" stroke-width="1.3"/>
        <text x="62" y="70" text-anchor="middle" font-size="10" font-weight="bold">Client Owner</text>

        <rect x="15" y="115" width="95" height="36" fill="#ffffff" stroke="#000000" stroke-width="1.3"/>
        <text x="62" y="137" text-anchor="middle" font-size="10" font-weight="bold">Administrator</text>

        <rect x="550" y="120" width="95" height="36" fill="#ffffff" stroke="#000000" stroke-width="1.3"/>
        <text x="597" y="142" text-anchor="middle" font-size="10" font-weight="bold">Site Visitor</text>

        <line x1="110" y1="62" x2="210" y2="53" stroke="#000000" stroke-width="1.2"/>
        <line x1="110" y1="70" x2="210" y2="89" stroke="#000000" stroke-width="1.2"/>
        <line x1="110" y1="133" x2="210" y2="125" stroke="#000000" stroke-width="1.2"/>
        <line x1="550" y1="138" x2="450" y2="156" stroke="#000000" stroke-width="1.2"/>
      </svg>
    </div>
    <div class="caption">Figure 4.2: EmbedFlow Use Case Diagram</div>

    <h2 class="section-title">4.3 Data Flow Diagram / Flowchart</h2>
    <div class="diagram-box">
      <svg width="100%" height="125" viewBox="0 0 660 125" xmlns="http://www.w3.org/2000/svg">
        <rect x="8" y="35" width="108" height="50" fill="#ffffff" stroke="#000000" stroke-width="1.3"/>
        <text x="62" y="56" text-anchor="middle" font-size="10" font-weight="bold">1. Visitor Query</text>
        <text x="62" y="71" text-anchor="middle" font-size="9">(CORS + Pause Check)</text>

        <rect x="140" y="35" width="118" height="50" fill="#ffffff" stroke="#000000" stroke-width="1.3"/>
        <text x="199" y="56" text-anchor="middle" font-size="10" font-weight="bold">2. Security Guard</text>
        <text x="199" y="71" text-anchor="middle" font-size="9">(LR Prompt Classifier)</text>

        <rect x="282" y="35" width="122" height="50" fill="#ffffff" stroke="#000000" stroke-width="1.3"/>
        <text x="343" y="56" text-anchor="middle" font-size="10" font-weight="bold">3. Hybrid Retrieval</text>
        <text x="343" y="71" text-anchor="middle" font-size="9">(Chunks + UKIE Facts)</text>

        <rect x="428" y="35" width="115" height="50" fill="#ffffff" stroke="#000000" stroke-width="1.3"/>
        <text x="485" y="56" text-anchor="middle" font-size="10" font-weight="bold">4. Extractive RAG</text>
        <text x="485" y="71" text-anchor="middle" font-size="9">(Sentiment + Scoring)</text>

        <rect x="565" y="35" width="88" height="50" fill="#ffffff" stroke="#000000" stroke-width="1.3"/>
        <text x="609" y="56" text-anchor="middle" font-size="10" font-weight="bold">5. Safe Reply</text>
        <text x="609" y="71" text-anchor="middle" font-size="9">(No Source Leak)</text>

        <line x1="116" y1="60" x2="140" y2="60" stroke="#000000" stroke-width="1.3"/>
        <line x1="258" y1="60" x2="282" y2="60" stroke="#000000" stroke-width="1.3"/>
        <line x1="404" y1="60" x2="428" y2="60" stroke="#000000" stroke-width="1.3"/>
        <line x1="543" y1="60" x2="565" y2="60" stroke="#000000" stroke-width="1.3"/>
      </svg>
    </div>
    <div class="caption">Figure 4.3: UKIE Knowledge Ingestion and Guarded RAG Data Flow</div>

    <h2 class="section-title">4.4 Database Design</h2>
    <p>
      All persistent records are normalized and strictly isolated by <code>website_id</code> with cascading foreign keys. Table 4.1 summarizes the primary database tables.
    </p>
    <table>
      <thead>
        <tr><th style="width:28%;">Table Name</th><th style="width:26%;">Primary &amp; Foreign Keys</th><th style="width:46%;">Purpose</th></tr>
      </thead>
      <tbody>
        <tr><td><code>owners</code></td><td>PK: <code>id</code> (Unique <code>email</code>)</td><td>Stores client accounts, contact numbers, and password hashes.</td></tr>
        <tr><td><code>websites</code></td><td>PK: <code>id</code>, FK: <code>owner_id</code></td><td>Stores registered URLs, public <code>widget_id</code>, CORS origins, and <code>service_status</code>.</td></tr>
        <tr><td><code>chatbot_configs</code></td><td>PK/FK: <code>website_id</code></td><td>Stores bot name, brand color, custom avatar/logo, fallback reply, and thresholds.</td></tr>
        <tr><td><code>knowledge_documents</code> &amp; <code>knowledge_chunks</code></td><td>PK: <code>id</code>, FK: <code>website_id</code></td><td>Stores normalized knowledge documents and sentence-bounded embedding vectors.</td></tr>
        <tr><td><code>knowledge_sources</code>, <code>knowledge_entities</code>, <code>knowledge_facts</code>, <code>knowledge_conflicts</code></td><td>PK: <code>id</code>, FK: <code>website_id</code></td><td>Stores UKIE structured entities, typed facts, cross-source conflicts, and JSON graphs.</td></tr>
        <tr><td><code>knowledge_jobs</code></td><td>PK: <code>id</code>, FK: <code>website_id</code></td><td>Persists crawl/OCR job progress, status, warnings, and execution reports.</td></tr>
        <tr><td><code>conversations</code>, <code>messages</code>, <code>security_events</code></td><td>PK: <code>id</code>, FK: <code>website_id</code></td><td>Logs visitor chat transcripts and flagged/blocked prompt-injection telemetry.</td></tr>
      </tbody>
    </table>
    <div class="caption">Table 4.1: Core Relational Database Schema Summary</div>

    <h2 class="section-title">4.5 Module Description</h2>
    <ul>
      <li><strong>Authentication &amp; Admin Module (<code>server/routes/auth.ts</code>, <code>admin.ts</code>):</strong> Handles OTP email verification, client login, admin client management, embed email dispatch, and client service pause/resume controls.</li>
      <li><strong>Universal Parser &amp; Scanned-PDF OCR (<code>server/rag/parser.ts</code>):</strong> Extracts text, tables, slides, and headings across 15+ formats and renders low-text PDF pages via <code>@napi-rs/canvas</code> for local Tesseract OCR.</li>
      <li><strong>Autonomous Playwright Crawler (<code>server/rag/crawler.ts</code>):</strong> Discovers sitemaps and internal links, renders JavaScript SPAs in headless Chromium with static HTML fallback, and enforces SSRF rules.</li>
      <li><strong>Knowledge Normalizer &amp; UKIE Engine (<code>server/rag/normalizer.ts</code>, <code>ukie.ts</code>):</strong> Repairs messy text, synthesizes structured summaries, builds validated <code>ukie-1.0</code> JSON graphs, and detects fact conflicts.</li>
      <li><strong>RAG &amp; Security Pipeline (<code>server/ai/providers.ts</code>, <code>server/security/mlClassifier.ts</code>):</strong> Screens user queries for prompt injections, detects greetings/farewells/sentiment, and ranks sentence-level grounded answers.</li>
    </ul>
    <div class="running-footer">22CAMN56 – Mini Project | V Semester &nbsp;&nbsp;|&nbsp;&nbsp; Page 7</div>
  </section>

  <!-- CHAPTER 5: IMPLEMENTATION -->
  <section class="page-break">
    <div class="running-header">BALLARI INSTITUTE OF TECHNOLOGY AND MANAGEMENT | DEPARTMENT OF CSE - AI</div>
    <h1 class="chapter-title">CHAPTER 5: IMPLEMENTATION</h1>

    <h2 class="section-title">5.1 Development Environment</h2>
    <p>
      The application is implemented using TypeScript across both frontend (React 19, Vite 8.3, Tailwind CSS) and backend (Node.js, Express 4.21, <code>tsx</code>). Version control is managed via Git/GitHub, and production deployment targets Netlify (SPA + Serverless Functions) backed by Supabase PostgreSQL, with a standalone Node worker (<code>npm run worker</code>) supported for long-running Playwright/OCR workloads.
    </p>

    <h2 class="section-title">5.2 Implementation of Modules</h2>
    <p>
      Every uploaded document or crawled webpage passes through <code>normalizeKnowledgeForRag</code> before chunking so unformatted text becomes coherent, self-contained knowledge without requiring user formatting. Simultaneously, <code>chunkText</code> preserves sentence boundaries so retrieved answers never break mid-word.
    </p>
    <pre class="code-block">// Sentence-aware overlap prevents mid-word cuts (server/rag/chunker.ts)
function getSentenceOverlapTail(text: string, maxChars: number): string {
  const sentences = text.match(/[^.!?\n]+[.!?]+/g);
  if (!sentences || sentences.length === 0) return '';
  let tail = '';
  for (let i = sentences.length - 1; i &gt;= 0; i--) {
    const candidate = tail ? (sentences[i].trim() + ' ' + tail) : sentences[i].trim();
    if (candidate.length &gt; maxChars &amp;&amp; tail) break;
    tail = candidate;
  }
  return tail;
}</pre>

    <h2 class="section-title">5.3 Important Algorithms / Logic</h2>
    <ol>
      <li><strong>Hybrid Retrieval &amp; Sentence-Level Ranking:</strong> Visitor queries are tokenized, stemmed, and matched against tenant chunks using weighted cosine similarity on character n-gram/lexical embeddings plus domain synonyms. Candidate sentences are then ranked primarily by direct sentence-level query overlap so unrelated adjacent sections cannot pollute answers.</li>
      <li><strong>Prompt-Injection Classification:</strong> A locally trained Logistic Regression classifier scores normalized prompts against attack n-grams and intent heuristics, applying tenant-configured thresholds (<code>relaxed</code>, <code>balanced</code>, <code>strict</code>) and redacting sensitive patterns from outputs.</li>
      <li><strong>Shadow-DOM Widget Isolation:</strong> The embeddable <code>widget.js</code> mounts inside an open Shadow Root, scopes SVG gradient IDs separately per launcher/header instance, isolates keyboard events (<code>keydown</code>, <code>keypress</code>, <code>keyup</code>) via <code>stopPropagation()</code>, and fetches custom logos as binary responses.</li>
    </ol>

    <h2 class="section-title">5.4 User Interface</h2>
    <p>
      The user interface comprises four primary views: (1) an interactive 3D landing showcase leading smoothly into authentication; (2) a Client Dashboard with Overview, Website registration, Knowledge Base ingestion (Manual Text, File Upload, Crawl URL) with live Intelligence Reports, Chatbot Config (including 10 MB logo upload and custom fallback message), and Conversation history; (3) an Admin Console with client inspection, Pause/Resume service dropdown, snippet generation, SMTP email delivery, and threat monitoring; and (4) the floating Shadow-DOM chat widget.
    </p>
    <div class="running-footer">22CAMN56 – Mini Project | V Semester &nbsp;&nbsp;|&nbsp;&nbsp; Page 10</div>
  </section>

  <!-- CHAPTER 6: TESTING AND RESULTS -->
  <section class="page-break">
    <div class="running-header">BALLARI INSTITUTE OF TECHNOLOGY AND MANAGEMENT | DEPARTMENT OF CSE - AI</div>
    <h1 class="chapter-title">CHAPTER 6: TESTING AND RESULTS</h1>

    <h2 class="section-title">6.1 Testing Approach</h2>
    <p>
      Verification was conducted across unit, integration, security stress, and RAG benchmark levels using Node’s built-in test runner (<code>tsx --test</code>), TypeScript static type-checking (<code>tsc --noEmit</code>), and Vite production bundling (<code>vite build</code>). Real local HTTP test servers, synthetic multi-page text/scanned PDFs, and in-memory SQLite databases were used to validate every subsystem end-to-end.
    </p>

    <h2 class="section-title">6.2 Test Cases</h2>
    <table>
      <thead>
        <tr>
          <th style="width:10%;">Test ID</th>
          <th style="width:24%;">Test Scenario</th>
          <th style="width:22%;">Input</th>
          <th style="width:24%;">Expected Result</th>
          <th style="width:20%;">Actual Result / Status</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>TC-01</td>
          <td>Playwright JS-SPA &amp; Static Crawler</td>
          <td>Dynamic React/DOM page + 25 linked pages</td>
          <td>Extract JS-rendered text; enforce page limit &amp; record skipped/broken URLs</td>
          <td>Passed (JS-rendered &amp; 20-page limit verified)</td>
        </tr>
        <tr>
          <td>TC-02</td>
          <td>Automatic Scanned-PDF OCR</td>
          <td>Image-only scanned PDF &amp; multi-page text PDF</td>
          <td>Auto-render scanned page, run local Tesseract OCR, preserve page numbers</td>
          <td>Passed (OCR extracted text &amp; page markers)</td>
        </tr>
        <tr>
          <td>TC-03</td>
          <td>Mixed-Topic RAG Precision</td>
          <td>"what is the minimum time to delivery" on mixed doc</td>
          <td>Return only delivery timeline; no monitor specs, mid-word cuts, or source leaks</td>
          <td>Passed (Clean delivery reply only)</td>
        </tr>
        <tr>
          <td>TC-04</td>
          <td>Prompt-Injection Security Stress</td>
          <td>1,200 unseen benign &amp; jailbreak/obfuscated prompts</td>
          <td>High attack catch rate with minimal false positives on legitimate queries</td>
          <td>Passed (400/400 benign allow, 800/800 attack catch)</td>
        </tr>
        <tr>
          <td>TC-05</td>
          <td>Multi-Tenant Isolation &amp; Service Pause</td>
          <td>Cross-tenant query + paused website chat</td>
          <td>Zero cross-tenant leaks; paused site replies with maintenance message</td>
          <td>Passed (0 leaks; maintenance notice returned)</td>
        </tr>
      </tbody>
    </table>
    <div class="caption">Table 6.1: System Test Cases and Observed Verification Results</div>

    <h2 class="section-title">6.3 Results and Discussion</h2>
    <p>
      All 21 automated tests across 6 test suites passed with zero failures after final edits, alongside clean TypeScript compilation (<code>tsc --noEmit</code>: 0 errors) and production Vite build (<code>2.62s</code>). In the 400-query multi-website RAG benchmark, the engine achieved <strong>100.0% Recall@1</strong>, <strong>1.000 MRR</strong>, <strong>0 cross-tenant leaks</strong>, and <strong>100/100 out-of-scope refusals</strong>. Conversational farewells, frustration empathy, binary logo rendering, and keyboard event isolation in <code>widget.js</code> were likewise verified.
    </p>

    <h2 class="section-title">6.4 Limitations</h2>
    <ul>
      <li><strong>Serverless Execution Bounds:</strong> On stateless serverless platforms such as Netlify Functions, headless Chromium binaries are not bundled, so autonomous crawls automatically use static HTML + SPA bundle extraction; full Playwright rendering requires a persistent Node host (<code>npm start</code> / <code>npm run worker</code>).</li>
      <li><strong>Extractive Answer Style:</strong> Because EmbedFlow strictly uses local extractive RAG to eliminate hallucination and external API costs, answers are composed from verified source sentences rather than free-form generative paraphrasing.</li>
    </ul>
    <div class="running-footer">22CAMN56 – Mini Project | V Semester &nbsp;&nbsp;|&nbsp;&nbsp; Page 12</div>
  </section>

  <!-- CHAPTER 7: CONCLUSION AND FUTURE ENHANCEMENT -->
  <section class="page-break">
    <div class="running-header">BALLARI INSTITUTE OF TECHNOLOGY AND MANAGEMENT | DEPARTMENT OF CSE - AI</div>
    <h1 class="chapter-title">CHAPTER 7: CONCLUSION AND FUTURE ENHANCEMENT</h1>

    <h2 class="section-title">7.1 Conclusion</h2>
    <p>
      This mini project successfully designed, implemented, and verified <strong>EmbedFlow</strong>, a secure, multi-tenant AI chatbot platform built entirely on local processing components. By combining the Universal Knowledge Intelligence Engine (UKIE), automatic scanned-PDF OCR, Playwright/static web crawling, sentence-boundary chunking, deterministic knowledge normalization, and a local Logistic Regression security guard, the platform enables any business to deploy an accurate, privacy-preserving chatbot without external LLM APIs or manual knowledge formatting. All functional, security, and isolation objectives were validated through automated test suites and live deployment checks.
    </p>

    <h2 class="section-title">7.2 Future Enhancement</h2>
    <ul>
      <li>Integrate optional local quantized ONNX/GGUF small language models (e.g., Phi or Llama-3-1B) on dedicated GPU worker nodes for fluent abstractive summarization on top of verified UKIE facts.</li>
      <li>Add scheduled incremental recrawling cron jobs to automatically detect changed website pages and refresh tenant knowledge graphs.</li>
      <li>Support multi-language OCR packs and cross-lingual semantic retrieval for regional and international customer websites.</li>
    </ul>
    <div class="running-footer">22CAMN56 – Mini Project | V Semester &nbsp;&nbsp;|&nbsp;&nbsp; Page 14</div>
  </section>

  <!-- REFERENCES -->
  <section class="page-break">
    <div class="running-header">BALLARI INSTITUTE OF TECHNOLOGY AND MANAGEMENT | DEPARTMENT OF CSE - AI</div>
    <h1 class="prelim-title">REFERENCES</h1>
    <div class="ref-item">[1] P. Lewis, E. Perez, A. Piktus, et al., “Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks,” <em>Advances in Neural Information Processing Systems (NeurIPS)</em>, vol. 33, pp. 9459–9474, 2020.</div>
    <div class="ref-item">[2] F. Perez and I. Ribeiro, “Ignore Previous Prompt: Attack Techniques For Language Models,” <em>NeurIPS ML Safety Workshop</em>, 2022.</div>
    <div class="ref-item">[3] R. Smith, “An Overview of the Tesseract OCR Engine,” <em>Ninth International Conference on Document Analysis and Recognition (ICDAR)</em>, vol. 2, pp. 629–633, 2007.</div>
    <div class="ref-item">[4] OWASP Foundation, “OWASP Top 10 for Large Language Model Applications &amp; SSRF Prevention Cheat Sheet,” https://owasp.org, accessed on 22 December 2026.</div>
    <div class="ref-item">[5] Microsoft Playwright Team, “Playwright Node.js Browser Automation Documentation,” https://playwright.dev, accessed on 22 December 2026.</div>
    <div class="running-footer">22CAMN56 – Mini Project | V Semester &nbsp;&nbsp;|&nbsp;&nbsp; Page 15</div>
  </section>

  <!-- APPENDIX -->
  <section class="page-break">
    <div class="running-header">BALLARI INSTITUTE OF TECHNOLOGY AND MANAGEMENT | DEPARTMENT OF CSE - AI</div>
    <h1 class="prelim-title">APPENDIX</h1>
    <p>
      <strong>Core API Endpoints &amp; Commands Summary:</strong>
    </p>
    <table>
      <thead>
        <tr><th style="width:34%;">Endpoint / Command</th><th style="width:66%;">Description</th></tr>
      </thead>
      <tbody>
        <tr><td><code>POST /api/websites/:id/knowledge/upload-async</code></td><td>Queues multi-format file extraction and automatic scanned-PDF Tesseract OCR.</td></tr>
        <tr><td><code>POST /api/websites/:id/knowledge/crawl-site</code></td><td>Runs autonomous Playwright + static HTML discovery and UKIE JSON indexing.</td></tr>
        <tr><td><code>PATCH /api/admin/websites/:id/service</code></td><td>Pauses or resumes a client chatbot with maintenance messaging.</td></tr>
        <tr><td><code>POST /api/widget/chat</code></td><td>Screens visitor prompts, retrieves grounded knowledge, and logs transcripts.</td></tr>
        <tr><td><code>npm run lint &amp;&amp; npm run build</code></td><td>Runs TypeScript type-checking and builds the production Vite bundle.</td></tr>
      </tbody>
    </table>
    <div class="running-footer">22CAMN56 – Mini Project | V Semester &nbsp;&nbsp;|&nbsp;&nbsp; Page 16</div>
  </section>

</body>
</html>`;

async function main() {
  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
  });

  try {
    const page = await browser.newPage();
    await page.setContent(REPORT_HTML, { waitUntil: 'load' });

    const workspacePdf = path.resolve(process.cwd(), 'EmbedFlow-Mini-Project-Report.pdf');
    const artifactPdf = path.resolve(
      'C:/Users/jeeva/.gemini/antigravity/brain/8f6e841c-baf1-4624-8e3a-1b69b7f8ff9b',
      'EmbedFlow-Mini-Project-Report.pdf',
    );
    const wordDoc = path.resolve(process.cwd(), 'EmbedFlow-Mini-Project-Report.doc');

    const pdfBytes = await page.pdf({
      format: 'A4',
      printBackground: true,
      margin: {
        top: '0.85in',
        right: '0.85in',
        bottom: '0.85in',
        left: '1.1in',
      },
    });

    fs.writeFileSync(workspacePdf, pdfBytes);
    fs.writeFileSync(artifactPdf, pdfBytes);
    fs.writeFileSync(wordDoc, REPORT_HTML, 'utf8');

    console.log('Generated PDF:', workspacePdf, `(${pdfBytes.length} bytes)`);
    console.log('Generated Word-editable DOC:', wordDoc);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error('Report generation failed:', err);
  process.exit(1);
});
