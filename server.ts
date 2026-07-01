import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: "15mb" }));

  // Initialize Gemini server-side using environment secrets
  const apiKey = process.env.GEMINI_API_KEY;
  const ai = new GoogleGenAI({
    apiKey: apiKey || "",
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      }
    }
  });

  // API endpoint for resume analysis
  app.post("/api/analyze", async (req, res) => {
    try {
      const { resumeText, jobDescription } = req.body;
      if (!resumeText) {
        return res.status(400).json({ error: "Resume text is required" });
      }

      if (!apiKey) {
        return res.status(500).json({ 
          error: "GEMINI_API_KEY is not configured on the server. Please configure it in the Secrets panel." 
        });
      }

      const model = "gemini-3.5-flash"; // Recommended for text/JSON extraction tasks

      const prompt = `Analyze the following resume text. Optionally compare it with the job description if provided.
      
Resume Text:
"""
${resumeText}
"""

${jobDescription ? `Job Description to compare against:\n"""\n${jobDescription}\n"""` : ""}

Please perform a comprehensive, objective, and detailed analysis of this resume.
You must return the analysis strictly as a JSON object matching the following structure:
{
  "overallScore": number (out of 100),
  "atsScore": number (out of 100),
  "grammarScore": number (out of 100),
  "professionalism": number (out of 100),
  "formatting": number (out of 100),
  "readability": number (out of 100),
  "keywordOptimization": number (out of 100),
  "strengths": string[],
  "weaknesses": string[],
  "missingSkills": string[],
  "improvements": string[],
  "summary": string,
  "recommendedRoles": {
    "role": string,
    "match": number,
    "explanation": string
  }[],
  "certifications": string[],
  "learningPath": string[],
  "interviewQuestions": {
    "question": string,
    "difficulty": string ("Easy" | "Medium" | "Hard"),
    "category": string,
    "expectedAnswer": string
  }[]
}

Make sure all scores are numbers between 0 and 100.
Provide exactly 10 relevant, tailored interview questions under 'interviewQuestions'.
Provide structured recommendations for 'recommendedRoles', 'certifications', 'learningPath', 'strengths', 'weaknesses', 'missingSkills', and 'improvements' based on the content of the resume.`;

      const response = await ai.models.generateContent({
        model: model,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              overallScore: { type: Type.INTEGER },
              atsScore: { type: Type.INTEGER },
              grammarScore: { type: Type.INTEGER },
              professionalism: { type: Type.INTEGER },
              formatting: { type: Type.INTEGER },
              readability: { type: Type.INTEGER },
              keywordOptimization: { type: Type.INTEGER },
              summary: { type: Type.STRING },
              strengths: {
                type: Type.ARRAY,
                items: { type: Type.STRING }
              },
              weaknesses: {
                type: Type.ARRAY,
                items: { type: Type.STRING }
              },
              missingSkills: {
                type: Type.ARRAY,
                items: { type: Type.STRING }
              },
              improvements: {
                type: Type.ARRAY,
                items: { type: Type.STRING }
              },
              recommendedRoles: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    role: { type: Type.STRING },
                    match: { type: Type.INTEGER },
                    explanation: { type: Type.STRING }
                  },
                  required: ["role", "match", "explanation"]
                }
              },
              certifications: {
                type: Type.ARRAY,
                items: { type: Type.STRING }
              },
              learningPath: {
                type: Type.ARRAY,
                items: { type: Type.STRING }
              },
              interviewQuestions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    question: { type: Type.STRING },
                    difficulty: { type: Type.STRING },
                    category: { type: Type.STRING },
                    expectedAnswer: { type: Type.STRING }
                  },
                  required: ["question", "difficulty", "category", "expectedAnswer"]
                }
              }
            },
            required: [
              "overallScore", "atsScore", "grammarScore", "professionalism", 
              "formatting", "readability", "keywordOptimization",
              "strengths", "weaknesses", "missingSkills", "improvements",
              "summary", "recommendedRoles", "certifications", "learningPath",
              "interviewQuestions"
            ]
          }
        }
      });

      const responseText = response.text;
      if (!responseText) {
        throw new Error("No text returned from Gemini API");
      }

      const parsedData = JSON.parse(responseText);
      res.json(parsedData);
    } catch (error: any) {
      console.error("Gemini analysis error:", error);
      res.status(500).json({ error: error?.message || "An error occurred during resume analysis" });
    }
  });

  // Serve static assets or mount Vite middleware
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer();
