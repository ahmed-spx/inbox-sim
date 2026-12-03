# Start with a small Linux computer that has Node 22
FROM node:22-alpine

# Work inside a folder called /app
WORKDIR /app

# Copy the package lists and install the helpers
COPY package*.json ./
RUN npm ci --omit=dev

# Copy all our code in
COPY . .

EXPOSE 3000
CMD ["npm", "start"]
