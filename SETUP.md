# Setup Guide

## Quick Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Get your Figma access token:**
   - Go to [Figma Account Settings](https://www.figma.com/settings)
   - Scroll to "Personal access tokens"
   - Create a new token
   - Copy the token

3. **Get your Figma file key:**
   - Open your Figma file
   - Look at the URL: `https://www.figma.com/file/FILE_KEY/File-Name`
   - Copy the `FILE_KEY` part

4. **Create a `.env` file:**
   ```bash
   # Create .env file
   cat > .env << EOF
   FIGMA_ACCESS_TOKEN=your_token_here
   FIGMA_FILE_KEY=your_file_key_here
   EOF
   ```

   Or manually create `.env` with:
   ```
   FIGMA_ACCESS_TOKEN=your_token_here
   FIGMA_FILE_KEY=your_file_key_here
   ```

5. **Pull from Figma:**
   ```bash
   ./pull.sh
   ```

   Or with file key as argument:
   ```bash
   ./pull.sh YOUR_FILE_KEY
   ```

## Environment Variables

- `FIGMA_ACCESS_TOKEN` (required) - Your Figma personal access token
- `FIGMA_FILE_KEY` (optional) - Default file key to use
- `FIGMA_PLUGIN_ID` (optional) - Plugin ID for plugin data writes

## File Key from URL

Your Figma file URL looks like:
```
https://www.figma.com/file/ABC123XYZ456/My-Design-File
                              ^^^^^^^^
                              This is your FILE_KEY
```

## Troubleshooting

**Error: FIGMA_ACCESS_TOKEN not set**
- Make sure you created a `.env` file
- Or export it: `export FIGMA_ACCESS_TOKEN=your_token`

**Error: File key required**
- Pass it as argument: `./pull.sh YOUR_FILE_KEY`
- Or set it in `.env`: `FIGMA_FILE_KEY=your_file_key`

**Error: npm command not found**
- Run `npm install` first to install dependencies
